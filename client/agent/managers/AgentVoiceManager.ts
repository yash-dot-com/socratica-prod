import { atom } from 'tldraw'
import { DEFAULT_VOICE_LANGUAGE, isVoiceLanguage, VOICE_AUTO_SEND_MS, VOICE_LANGUAGES, type VoiceLanguage, type VoiceState, type SpeechPlaybackOptions } from '../../../shared/types/Voice'
import { SpeechServiceError, providerSpeechError, speechError } from '../../voice/errors'
import { SarvamSpeaker } from '../../voice/SarvamSpeaker'
import { openVoiceSocket, pcmToBase64 } from '../../voice/socket'
import { BaseAgentManager } from './BaseAgentManager'

const TRANSCRIPT_IDLE_MS = 20000
const FINAL_TRANSCRIPT_MS = 5000
const VOICE_LANGUAGE_KEY = 'socratica:spoken-language:v1'

function spokenWords(text: string) {
	return text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)?.join(' ') ?? ''
}

function readVoiceLanguage(): VoiceLanguage {
	try {
		const value = localStorage.getItem(VOICE_LANGUAGE_KEY)
		if (value && isVoiceLanguage(value)) return value
	} catch { return DEFAULT_VOICE_LANGUAGE }
	return DEFAULT_VOICE_LANGUAGE
}

/** Ephemeral voice session. Only final questions enter the existing chat history. */
export class AgentVoiceManager extends BaseAgentManager {
	private $state = atom<VoiceState>('hands-free voice', {
		active: false, muted: false, phase: 'off', language: readVoiceLanguage(), partial: '', lastTranscript: '', error: null,
	})
	private session = 0
	private turn = 0
	private requestVersion = 0
	private speechFailed = false
	private narrationVersion = 0
	private playingKind: 'reply' | 'lesson' | null = null
	private startup: AbortController | null = null
	private context: AudioContext | null = null
	private microphone: MediaStream | null = null
	private capture: AudioWorkletNode | null = null
	private source: MediaStreamAudioSourceNode | null = null
	private silent: GainNode | null = null
	private stt: ReturnType<typeof openVoiceSocket> | null = null
	private heartbeat: ReturnType<typeof setInterval> | undefined
	private speaker: SarvamSpeaker | null = null
	private speechTail: Promise<void> = Promise.resolve()
	private userSpeaking = false
	private partialTranscript = ''
	private playbackWords = ''
	private playbackEndedAt = 0
	private pendingSegments: string[] = []
	private utteranceId: string | undefined
	private utteranceStartedAt = 0
	private commitTimer: ReturnType<typeof setTimeout> | undefined
	private composerSubmit: (() => void) | undefined
	private ignoreUntilFinal = false
	private transcriptTimer: ReturnType<typeof setTimeout> | undefined
	private microphoneReady = false
	private captureAfter = 0
	private questionTimer: ReturnType<typeof setTimeout> | undefined
	private recovering = false
	private recoveryTimes: number[] = []
	private removePageListener: (() => void) | null = null

	getState() { return this.$state.get() }
	registerComposerSubmit(submit: () => void) {
		this.composerSubmit = submit
		return () => { if (this.composerSubmit === submit) this.composerSubmit = undefined }
	}

	takeComposerTranscript() {
		const text = this.getState().partial
		if (!text) return ''
		const inProgress = this.userSpeaking
		this.clearUtterance()
		this.ignoreUntilFinal = inProgress
		this.patch({ partial: '', ...(!this.playingKind ? { phase: this.agent.requests.isGenerating() ? 'thinking' : 'listening' } : {}) })
		return text
	}

	prepareComposerQuestion(text: string) {
		if (!this.getState().partial) return
		const id = this.utteranceId
		const receivedAt = this.utteranceStartedAt || Date.now()
		this.takeComposerTranscript()
		this.trackQuestion(text, id, receivedAt)
	}
	getTurnVersion() { return this.requestVersion }
	isInputPending() { return this.getState().active && (!!this.partialTranscript || this.pendingSegments.length > 0) }
	getLanguageName() { return VOICE_LANGUAGES[this.getState().language] }
	setLanguage(language: VoiceLanguage) {
		if (this.getState().active) return
		this.patch({ language })
		try { localStorage.setItem(VOICE_LANGUAGE_KEY, language) } catch {}
	}
	private patch(patch: Partial<VoiceState>) { this.$state.update((state) => ({ ...state, ...patch })) }

	async start() {
		if (this.getState().active) return
		const session = ++this.session
		this.recoveryTimes = []
		this.patch({ active: true, muted: false, phase: 'connecting', error: null, partial: '', lastTranscript: '', question: undefined })
		try {
			if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
				throw new Error('Hands-free mode needs a browser with microphone support on localhost or HTTPS.')
			}
			// Unlock playback during the Start button gesture, before network/permission awaits.
			const context = new AudioContext()
			this.context = context
			this.startup = new AbortController()
			const [response] = await Promise.all([
				fetch('/api/voice/config', { signal: this.startup.signal }),
				context.resume(),
			])
			if (!response.ok) {
				const data = await response.json() as { error?: string }
				throw new Error(data.error || 'Voice is not configured on the server.')
			}
			if (session !== this.session) return
			const microphone = navigator.mediaDevices.getUserMedia({ audio: {
				channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true,
			} }).then((stream) => {
				if (session === this.session) this.microphone = stream
				else stream.getTracks().forEach((track) => track.stop())
				return stream
			})
			const worklet = context.audioWorklet.addModule(new URL('../../voice/capture.worklet.js', import.meta.url).href)
			const speaker = new SarvamSpeaker(context, this.getState().language,
				(error) => { if (session === this.session) this.noteSpeechError(error) },
				() => {
					if (session !== this.session) return
					this.patch({ phase: 'speaking', ...(this.speechFailed ? { error: null } : {}) })
					this.speechFailed = false
					this.watchQuestion()
					this.trace('audio_scheduled')
				})
			this.speaker = speaker
			void speaker.prepare().catch(() => undefined)
			const [stream] = await Promise.all([microphone, worklet, this.connectMicrophone(session)])
			if (session !== this.session) return
			for (const track of stream.getTracks()) track.onended = () => {
				if (session === this.session) this.fail(new Error('Microphone disconnected. Connect it and start again.'))
			}
			this.source = context.createMediaStreamSource(stream)
			this.capture = new AudioWorkletNode(context, 'voice-capture')
			this.silent = context.createGain()
			this.silent.gain.value = 0
			this.source.connect(this.capture)
			this.capture.connect(this.silent).connect(context.destination)
			this.capture.onprocessorerror = () => this.fail(new Error('Microphone processing stopped. Your lesson is saved; reconnect voice.'))
			this.capture.port.onmessage = (event: MessageEvent<{ audio: ArrayBuffer; capturedAt: number }>) => {
				try {
					if (session !== this.session || this.getState().muted || !this.microphoneReady || this.stt?.socket.readyState !== WebSocket.OPEN) return
					const { audio, capturedAt } = event.data
					if (capturedAt < this.captureAfter || context.currentTime - capturedAt > 0.35) return
					if (this.stt.socket.bufferedAmount > 48000) {
						void this.recoverMicrophone('Voice fell behind. Your lesson is saved; please repeat your question after reconnection.')
						return
					}
					this.stt.socket.send(JSON.stringify({ event: 'audio_input', audio: pcmToBase64(audio) }))
				} finally { this.capture?.port.postMessage({ type: 'ack' }) }
			}
			const onPageHide = () => this.stop()
			window.addEventListener('pagehide', onPageHide)
			this.removePageListener = () => window.removeEventListener('pagehide', onPageHide)
			this.patch({ phase: 'listening' })
			this.attachNarrator()
		} catch (error) {
			if (session === this.session) this.fail(error instanceof Error ? error : new Error('Could not start hands-free mode.'))
		}
	}

	private async connectMicrophone(session: number) {
		this.microphoneReady = false
		this.stt?.close()
		clearInterval(this.heartbeat)
		const connection = openVoiceSocket('stt', this.getState().language,
			(message) => { if (session === this.session && this.stt === connection) this.receive(message) },
			(error) => {
				if (session !== this.session || this.stt !== connection || this.recovering) return
				if (this.capture) void this.recoverMicrophone(error.message)
				else this.fail(error)
			})
		this.stt = connection
		await connection.ready
		if (session !== this.session || this.stt !== connection) return
		this.microphoneReady = true
		this.captureAfter = this.context?.currentTime ?? 0
		this.heartbeat = setInterval(() => {
			if (connection.socket.readyState === WebSocket.OPEN) connection.socket.send('{"event":"ping"}')
		}, 20000)
	}

	private async recoverMicrophone(message: string) {
		if (!this.getState().active || this.getState().muted || this.recovering) return
		const now = Date.now()
		this.recoveryTimes = this.recoveryTimes.filter((time) => now - time < 60000)
		if (this.recoveryTimes.length >= 2) { this.fail(new Error('Voice could not recover. Your lesson is saved; reconnect or type your question.')); return }
		this.recoveryTimes.push(now)
		this.recovering = true
		this.microphoneReady = false
		const session = this.session
		this.clearUtterance()
		this.patch({ ...(!this.playingKind ? { phase: 'connecting' as const } : {}), partial: '', error: message })
		this.trace('microphone_reconnecting')
		try {
			await this.connectMicrophone(session)
			if (session === this.session && !this.playingKind) this.patch({ phase: 'listening' })
		} catch (error) {
			if (session === this.session) this.fail(error instanceof Error ? error : new Error('Voice reconnection failed. Your lesson is saved.'))
		} finally { if (session === this.session) this.recovering = false }
	}

	private receive(message: any) {
		if (!this.getState().active || this.getState().muted) return
		if (message.event === 'error' || message.type === 'error') {
			const failure = providerSpeechError(message)
			if (failure.retryable && this.capture) {
				void this.recoverMicrophone('The microphone connection was interrupted. Please repeat any unfinished question.')
				return
			}
			this.fail(new Error(this.isProviderAccountError(failure)
				? 'Your speech provider stopped listening. Check account access or quota, or continue by typing.'
				: 'Speech recognition stopped. Your lesson is saved. Reconnect voice or continue by typing.'))
			return
		}
		if (this.ignoreUntilFinal) {
			if (message.event === 'vad.speech_start') this.ignoreUntilFinal = false
			else {
				if (message.event === 'transcript.final') this.ignoreUntilFinal = false
				return
			}
		}
		if (message.event === 'vad.speech_start') this.speechStart()
		if (message.event === 'vad.speech_end' && this.userSpeaking) this.waitForTranscript(FINAL_TRANSCRIPT_MS)
		if (message.event === 'transcript.partial' && typeof message.text === 'string' && message.text.trim()) {
			const words = spokenWords(message.text)
			if (!words || this.isPlaybackEcho(words)) return
			this.speechStart()
			this.partialTranscript = message.text.trim()
			this.waitForTranscript()
			this.patch({ partial: [...this.pendingSegments, this.partialTranscript].join(' '),
				...(!this.playingKind ? { phase: 'hearing' as const } : {}) })
		}
		if (message.event !== 'transcript.final' || typeof message.text !== 'string') return
		const text = message.text.trim()
		const words = spokenWords(text)
		clearTimeout(this.transcriptTimer)
		this.userSpeaking = false
		this.partialTranscript = ''
		if (words && !this.isPlaybackEcho(words)) {
			if (!this.pendingSegments.length) {
				this.cancelReply()
				this.agent.teaching.hold()
				clearTimeout(this.questionTimer)
			}
			this.pendingSegments.push(text)
		}
		if (!this.pendingSegments.length) {
			this.clearUtterance()
			this.patch({ partial: '', ...(!this.playingKind ? { phase: this.agent.requests.isGenerating() ? 'thinking' : 'listening' } : {}) })
			return
		}
		this.utteranceId ??= crypto.randomUUID()
		this.utteranceStartedAt ||= Date.now()
		this.trace('transcript_final', this.utteranceId)
		this.patch({ partial: this.pendingSegments.join(' '), phase: 'hearing', error: null })
		this.scheduleComposerSend()
	}

	private isPlaybackEcho(words: string) {
		return words.includes(' ') && (this.getState().phase === 'speaking' || Date.now() - this.playbackEndedAt < 1400) &&
			` ${this.playbackWords} `.includes(` ${words} `)
	}

	private scheduleComposerSend() {
		clearTimeout(this.commitTimer)
		const autoSendAt = Date.now() + VOICE_AUTO_SEND_MS
		this.patch({ autoSendAt })
		this.commitTimer = setTimeout(() => {
			const state = this.getState()
			if (!state.active || state.muted || state.autoSendAt !== autoSendAt) return
			this.patch({ autoSendAt: undefined })
			this.composerSubmit?.()
		}, VOICE_AUTO_SEND_MS)
	}

	private clearUtterance() {
		clearTimeout(this.commitTimer)
		clearTimeout(this.transcriptTimer)
		this.pendingSegments = []
		this.utteranceId = undefined
		this.utteranceStartedAt = 0
		this.userSpeaking = false
		this.partialTranscript = ''
		this.ignoreUntilFinal = false
		if (this.getState().autoSendAt !== undefined) this.patch({ autoSendAt: undefined })
	}

	private waitForTranscript(timeout = TRANSCRIPT_IDLE_MS) {
		clearTimeout(this.transcriptTimer)
		this.transcriptTimer = setTimeout(() => {
			if (this.pendingSegments.length && !this.partialTranscript) { this.userSpeaking = false; this.scheduleComposerSend(); return }
			const text = this.partialTranscript
			this.clearUtterance()
			this.patch({ partial: '', ...(!this.playingKind ? { phase: this.agent.requests.isGenerating() ? 'thinking' : 'listening' } : {}),
				...(text ? { error: 'Speech recognition did not finish that question. Please repeat it or type it.' } : {}) })
			this.watchQuestion()
		}, timeout)
	}

	private speechStart() {
		clearTimeout(this.commitTimer)
		if (this.getState().autoSendAt !== undefined) this.patch({ autoSendAt: undefined })
		if (this.userSpeaking || !this.getState().active || this.getState().muted) return
		this.userSpeaking = true
		this.utteranceId ??= crypto.randomUUID()
		this.utteranceStartedAt ||= Date.now()
		this.trace('speech_started', this.utteranceId)
		this.waitForTranscript()
	}

	private trackQuestion(text: string, id: string = crypto.randomUUID(), receivedAt = Date.now()) {
		this.patch({ partial: '', lastTranscript: text, phase: 'queued', error: null,
			question: { id, text, status: 'queued', receivedAt } })
		this.watchQuestion()
		this.trace('question_queued')
	}

	retryQuestion() {
		if (!this.getState().active || this.getState().muted || this.userSpeaking || this.isInputPending()) return
		const question = this.getState().question
		if (!question || (question.status !== 'failed' && !question.slow)) return
		const text = question.text
		this.trackQuestion(text)
		this.agent.interrupt({ input: { agentMessages: [text], userMessages: [text], source: 'user',
			bounds: this.agent.editor.getViewportPageBounds(), contextItems: this.agent.context.getItems() } })
	}

	onAgentAction() {
		const question = this.getState().question
		if (question?.status !== 'queued') return
		this.patch({ question: { ...question, status: 'working' } })
		this.watchQuestion()
		this.trace('first_agent_action')
	}

	noteLessonProgress() {
		this.watchQuestion()
		this.trace('preparation_checkpoint')
	}

	private watchQuestion() {
		clearTimeout(this.questionTimer)
		const question = this.getState().question
		if (!question || question.status === 'answered' || question.status === 'failed') return
		if (question.slow) this.patch({ question: { ...question, slow: false } })
		this.questionTimer = setTimeout(() => {
			const current = this.getState().question
			if (current?.id !== question.id || current.status === 'answered' || current.status === 'failed') return
			if (this.speaker?.isSpeaking() || this.agent.teaching.getState()?.status === 'playing') { this.watchQuestion(); return }
			this.patch({ question: { ...current, slow: true } })
			this.trace('question_waiting')
		}, 45000)
	}

	onRequestError() {
		clearTimeout(this.questionTimer)
		const question = this.getState().question
		if (!question || question.status === 'answered') return
		this.patch({ question: { ...question, status: 'failed' }, error: 'Your question could not be completed. Retry it or edit it in the composer.' })
		this.trace('question_failed')
	}

	private trace(event: string, questionId = this.getState().question?.id) {
		const state = this.getState()
		console.debug('[voice]', { event, at: new Date().toISOString(), session: this.session,
			questionId, elapsedMs: state.question?.id === questionId && state.question ? Date.now() - state.question.receivedAt : undefined,
			lessonId: this.agent.teaching.getState()?.plan.id, step: this.agent.teaching.getState()?.stepIndex })
	}

	private attachNarrator() {
		this.agent.teaching.setNarrator({
			speak: (text, options) => this.queueSpeech(text, 'lesson', options),
			cancel: () => {
				this.narrationVersion++
				if (this.playingKind === 'lesson') this.speaker?.cancel()
			},
		})
	}

	beginAgentTurn(text?: string) {
		this.requestVersion++
		if (text !== undefined && this.getState().question?.text !== text) this.patch({ question: undefined })
		this.cancelReply()
		if (this.getState().active) {
			this.patch({ phase: 'thinking', partial: '' })
			if (!this.getState().muted) void this.speaker?.prepare().catch(() => undefined)
		}
		this.trace('agent_started')
		return this.requestVersion
	}

	/** Called for complete message actions, never partial model JSON. */
	enqueueReply(text: string) { void this.queueSpeech(text).catch(() => undefined) }

	private queueSpeech(text: string, kind: 'reply' | 'lesson' = 'reply', options?: SpeechPlaybackOptions): Promise<void> {
		if (!this.getState().active || this.getState().muted) {
			return kind === 'lesson'
				? Promise.reject(new SpeechServiceError('Speech is not ready; the lesson position is saved.', 'SPEECH_NOT_READY'))
				: Promise.resolve()
		}
		const turn = this.turn
		const narrationVersion = this.narrationVersion
		const speaker = this.speaker
		const speech = this.speechTail.then(async () => {
			if (turn !== this.turn || !this.getState().active || this.getState().muted || !speaker) return
			if (kind === 'lesson' && narrationVersion !== this.narrationVersion) return
			if (kind === 'reply' && this.pendingSegments.length) return
			this.playingKind = kind
			this.patch({ phase: 'thinking' })
			try {
				this.playbackWords = spokenWords(text)
				this.playbackEndedAt = 0
				await speaker.speak(text, options)
				if (turn === this.turn && this.getState().active) this.patch({ phase: 'listening' })
			} catch (error) {
				if (turn !== this.turn || (kind === 'lesson' && narrationVersion !== this.narrationVersion)) return
				if (!this.speechFailed) this.noteSpeechError(error instanceof Error ? error : new Error('Narration failed.'))
				if (kind === 'lesson') {
					this.agent.teaching.pauseForSpeechError('Speech paused here. Say continue to retry from the last completed segment.')
					throw error
				}
			} finally {
				if (turn === this.turn) { this.playingKind = null; this.playbackEndedAt = Date.now() }
			}
		})
		this.speechTail = speech.catch(() => undefined)
		return speech
	}

	async finishReply(requestVersion: number) {
		if (requestVersion !== this.requestVersion) return false
		await this.speechTail
		// A cancelled sound is not a cancelled request. Wait for an actual new spoken turn.
		while (this.isInputPending() && requestVersion === this.requestVersion) {
			await new Promise<void>((resolve) => setTimeout(resolve, 25))
		}
		if (requestVersion !== this.requestVersion || !this.getState().active || this.getState().muted) return false
		const question = this.getState().question
		if (question && question.status !== 'failed') {
			clearTimeout(this.questionTimer)
			this.patch({ question: { ...question, status: 'answered', slow: false } })
			this.trace('reply_finished')
		}
		this.patch({ phase: 'listening' })
		return true
	}

	/** Committed user input invalidates actions; transient barge-in invalidates only audio. */
	supersedeRequest() { this.requestVersion++; this.cancelReply() }

	private isProviderAccountError(error: SpeechServiceError) {
		return error.status === 401 || error.status === 402 || error.status === 403
			|| /^(?:speech_http_)?40[123]$|quota|unauthori[sz]ed/i.test(error.code)
	}

	private noteSpeechError(error: Error) {
		if (!this.getState().active) return
		const failure = speechError(error)
		this.speechFailed = true
		console.warn('[voice-output]', { code: failure.code, status: failure.status, requestId: failure.requestId, message: failure.message })
		const listening = this.microphoneReady && this.context?.state === 'running'
		this.patch({ error: this.isProviderAccountError(failure)
			? `Speech output is unavailable. Check your speech provider's account access or quota.${listening ? ' The microphone is still listening.' : ''}`
			: listening
			? 'Speech output paused. I’m still listening — say continue to retry the lesson, or ask your question.'
			: 'Audio output was interrupted. Return to the app or reconnect voice if it does not resume; your lesson is saved.',
			...(!this.userSpeaking && listening ? { phase: 'listening' as const } : {}) })
		this.trace('speech_output_failed')
	}

	async retrySpeech() {
		if (!this.getState().active || !this.speaker) return
		this.speaker.cancel()
		this.agent.teaching.hold()
		if (this.agent.teaching.getState() || this.agent.teaching.getDraft()) {
			this.agent.teaching.control('continue')
			return
		}
		try { await this.speaker.prepare(); this.patch({ error: null }) }
		catch (error) { this.noteSpeechError(error instanceof Error ? error : new Error('Speech reconnection failed.')) }
	}

	cancelReply() {
		this.turn++
		this.playingKind = null
		this.playbackWords = ''
		this.speaker?.cancel()
		if (this.getState().active) this.patch({ phase: 'listening' })
	}

	async toggleMute() {
		if (!this.getState().active) return
		const muted = !this.getState().muted
		this.patch({ muted, partial: '' })
		this.clearUtterance()
		this.cancelReply()
		this.agent.teaching.pause()
		this.microphone?.getAudioTracks().forEach((track) => { track.enabled = !muted })
		if (muted) {
			this.agent.teaching.setNarrator(null)
			clearInterval(this.heartbeat)
			this.microphoneReady = false
			this.stt?.close(); this.stt = null
		} else {
			const session = this.session
			this.patch({ phase: 'connecting' })
			try {
				await this.connectMicrophone(session)
				if (session === this.session && !this.getState().muted) { this.attachNarrator(); this.patch({ phase: 'listening' }) }
			} catch (error) {
				if (session === this.session) this.fail(error instanceof Error ? error : new Error('Could not reconnect the microphone.'))
			}
		}
	}

	stop() {
		if (!this.getState().active && !this.context && !this.stt) return
		this.turn++
		this.requestVersion++
		this.session++
		clearTimeout(this.questionTimer)
		this.patch({ active: false, muted: false, phase: 'off', partial: '' })
		this.startup?.abort(); this.startup = null
		this.agent.teaching.setNarrator(null)
		this.clearUtterance()
		this.microphoneReady = false
		this.recovering = false
		clearInterval(this.heartbeat)
		this.stt?.close(); this.stt = null
		this.speaker?.cancel(); this.speaker = null
		this.playingKind = null
		this.playbackWords = ''
		if (this.capture) { this.capture.port.onmessage = null; this.capture.onprocessorerror = null; this.capture.port.close() }
		this.capture?.disconnect(); this.capture = null
		this.source?.disconnect(); this.source = null
		this.silent?.disconnect(); this.silent = null
		this.microphone?.getTracks().forEach((track) => { track.onended = null; track.stop() })
		this.microphone = null
		if (this.context) void this.context.close().catch(() => undefined)
		this.context = null
		this.removePageListener?.(); this.removePageListener = null
		this.speechTail = Promise.resolve()
	}

	private fail(error: Error) {
		this.stop()
		const message = error.name === 'NotAllowedError' ? 'Microphone permission was denied. Allow microphone access and start again.'
			: error.name === 'NotFoundError' ? 'No microphone was found. Connect one and start again.' : error.message
		this.patch({ phase: 'error', error: message })
	}

	reset() { this.stop(); this.patch({ error: null, lastTranscript: '' }) }
	override dispose() { this.stop(); super.dispose() }
}
