import type { SpeechPlaybackOptions, VoiceLanguage } from '../../shared/types/Voice'
import { SpeechServiceError, providerSpeechError, speechError } from './errors'
import { openVoiceSocket } from './socket'

/** A fresh, bounded provider session per spoken segment; never a whole-lesson session. */
export class SarvamSpeaker {
	private generation = 0
	private busy = false
	private connection: ReturnType<typeof openVoiceSocket> | null = null
	private heartbeat: ReturnType<typeof setInterval> | undefined
	private timeout: ReturnType<typeof setTimeout> | undefined
	private retryTimer: ReturnType<typeof setTimeout> | undefined
	private releaseRetry: (() => void) | null = null
	private resumeWaiters = new Set<() => void>()
	private onContextStateChange = () => {
		if (this.pending && this.context.state !== 'running') this.fail(new SpeechServiceError('Audio playback was interrupted.', 'AUDIO_DEVICE', false))
	}
	private sources = new Set<AudioBufferSourceNode>()
	private nextTime = 0
	private final = false
	private receivedAudio = false
	private carry: number | null = null
	private lastFailure: SpeechServiceError | null = null
	private pending: { resolve(): void; reject(error: Error): void } | null = null

	constructor(private context: AudioContext, private language: VoiceLanguage,
		private onFailure: (error: Error) => void, private onAudioScheduled: () => void = () => undefined) {}

	isSpeaking() { return this.busy }

	async prepare() {
		if (!this.connection) {
			this.lastFailure = null
			const connection = openVoiceSocket('tts', this.language,
				(message) => {
					if (this.connection !== connection) return
					try { this.receive(message) } catch (error) { this.fail(speechError(error)) }
				},
				(error) => {
					if (this.connection !== connection) return
					// Generation may finish and close while the browser is still playing its buffers.
					if (this.final && this.receivedAudio && this.pending) this.closeSocket()
					else this.fail(speechError(error))
				})
			this.connection = connection
			this.heartbeat = setInterval(() => {
				if (connection.socket.readyState === WebSocket.OPEN) connection.socket.send('{"type":"ping"}')
			}, 20000)
		}
		return this.connection.ready
	}

	async speak(text: string, options: SpeechPlaybackOptions = {}) {
		if (!text.trim()) return
		if (this.busy) throw new SpeechServiceError('A narration is already playing.', 'PLAYBACK_BUSY', false)
		const generation = this.generation
		this.busy = true
		const requested = options.startOffset ?? 0
		let offset = Number.isFinite(requested) ? Math.max(0, Math.min(text.length, Math.floor(requested))) : 0
		try {
			while (offset < text.length) {
				// Short complete sentences give useful recovery boundaries and limit queued audio.
				const end = segmentEnd(text, offset)
				const segment = text.slice(offset, end)
				if (!segment.trim()) { offset = end; options.onProgress?.(offset); continue }
				for (let attempt = 0; ; attempt++) {
					if (generation !== this.generation) return
					try { await this.speakSegment(segment, generation); break }
					catch (error) {
						if (generation !== this.generation) return
						const failure = speechError(error)
						console.warn('[speech]', { event: 'segment_failed', code: failure.code, status: failure.status,
							requestId: failure.requestId, offset, attempt, receivedAudio: this.receivedAudio, message: failure.message })
						// Never automatically replay a segment that might already have been heard.
						if (attempt > 0 || !failure.retryable || this.receivedAudio) throw failure
						await this.waitToRetry()
					}
				}
				if (generation !== this.generation) return
				offset = end
				options.onProgress?.(offset)
				// Bulbul v3 documents a 2,500-character session limit. Each segment owns its socket.
				this.closeSocket()
			}
		} catch (error) {
			if (generation !== this.generation) return
			const failure = speechError(error)
			this.onFailure(failure)
			throw failure
		} finally { if (generation === this.generation) this.busy = false }
	}

	private async speakSegment(text: string, generation: number) {
		this.final = false
		this.receivedAudio = false
		this.carry = null
		const socket = await this.prepare()
		if (generation !== this.generation) return
		await this.resumeContext()
		if (generation !== this.generation) return
		if (socket.readyState !== WebSocket.OPEN) throw this.lastFailure ?? new SpeechServiceError('Speech connection closed before narration.')
		this.nextTime = this.context.currentTime
		this.context.addEventListener('statechange', this.onContextStateChange)
		return new Promise<void>((resolve, reject) => {
			this.pending = { resolve, reject }
			this.watchdog(12000)
			try {
				socket.send(JSON.stringify({ type: 'text', data: { text } }))
				socket.send('{"type":"flush"}')
			} catch (error) { this.fail(speechError(error)) }
		})
	}

	private receive(message: any) {
		if (message.type === 'error' || message.event === 'error') { this.fail(providerSpeechError(message)); return }
		if (!this.pending) return
		if (message.type === 'audio' && typeof message.data?.audio === 'string') {
			this.watchdog()
			if (message.data.audio.length > 8 * 1024 * 1024) throw new SpeechServiceError('Speech audio packet was too large.', 'AUDIO_LIMIT', false)
			const raw = atob(message.data.audio)
			let bytes = Uint8Array.from(raw, (char) => char.charCodeAt(0))
			if (raw.startsWith('RIFF')) {
				let offset = 12
				const view = new DataView(bytes.buffer)
				let found = false
				while (offset + 8 <= bytes.length) {
					const length = view.getUint32(offset + 4, true)
					if (raw.slice(offset, offset + 4) === 'data') { bytes = bytes.slice(offset + 8, offset + 8 + length); found = true; break }
					offset += 8 + length + (length % 2)
				}
				if (!found) throw new SpeechServiceError('Speech audio was not valid PCM.', 'AUDIO_FORMAT', false)
			}
			if (this.carry !== null) {
				const joined = new Uint8Array(bytes.length + 1)
				joined[0] = this.carry; joined.set(bytes, 1); bytes = joined
			}
			this.carry = bytes.length % 2 ? bytes[bytes.length - 1] : null
			const samples = Math.floor(bytes.length / 2)
			if (!samples) return
			if (this.nextTime - this.context.currentTime > 120) throw new SpeechServiceError('Speech playback exceeded its buffer limit.', 'AUDIO_LIMIT', false)
			const buffer = this.context.createBuffer(1, samples, 24000)
			const channel = buffer.getChannelData(0)
			const view = new DataView(bytes.buffer, bytes.byteOffset, samples * 2)
			for (let index = 0; index < samples; index++) channel[index] = view.getInt16(index * 2, true) / 32768
			const source = this.context.createBufferSource()
			source.buffer = buffer
			source.connect(this.context.destination)
			this.sources.add(source)
			source.onended = () => { this.sources.delete(source); source.disconnect(); this.finishIfDrained() }
			const start = this.receivedAudio ? Math.max(this.context.currentTime + 0.025, this.nextTime)
				: this.context.currentTime + 0.4
			source.start(start)
			if (!this.receivedAudio) this.onAudioScheduled()
			this.nextTime = start + buffer.duration
			this.receivedAudio = true
		} else if (message.type === 'event' && message.data?.event_type === 'final') {
			this.final = true
			clearTimeout(this.timeout)
			if (!this.receivedAudio) this.fail(new SpeechServiceError('The speech provider returned no audio.', 'EMPTY_AUDIO'))
			else {
				this.closeSocket()
				this.timeout = setTimeout(() => this.fail(new SpeechServiceError('Audio playback did not finish.', 'PLAYBACK_TIMEOUT', false)),
					Math.max(5000, (this.nextTime - this.context.currentTime) * 1000 + 5000))
				this.finishIfDrained()
			}
		}
	}

	private finishIfDrained() {
		if (!this.final || this.sources.size || !this.pending) return
		const pending = this.pending
		this.pending = null
		clearTimeout(this.timeout)
		this.context.removeEventListener('statechange', this.onContextStateChange)
		pending.resolve()
	}

	private watchdog(timeout = 30000) {
		clearTimeout(this.timeout)
		this.timeout = setTimeout(() => this.fail(new SpeechServiceError('Speech generation timed out.', 'SPEECH_TIMEOUT')), timeout)
	}

	private resumeContext() {
		return new Promise<void>((resolve, reject) => {
			let settled = false
			const finish = (error?: unknown) => {
				if (settled) return
				settled = true
				clearTimeout(timer)
				this.resumeWaiters.delete(cancel)
				if (error) reject(error)
				else resolve()
			}
			const cancel = () => finish()
			const timer = setTimeout(() => finish(new SpeechServiceError('Audio output could not resume.', 'AUDIO_DEVICE', false)), 10000)
			this.resumeWaiters.add(cancel)
			try { void this.context.resume().then(() => finish(), (error) => finish(error)) }
			catch (error) { finish(error) }
		})
	}

	private waitToRetry() {
		return new Promise<void>((resolve) => { this.releaseRetry = resolve; this.retryTimer = setTimeout(() => { this.releaseRetry = null; resolve() }, 500) })
	}

	private closeSocket() {
		clearInterval(this.heartbeat)
		this.connection?.close()
		this.connection = null
	}

	private stopSources() {
		this.context.removeEventListener('statechange', this.onContextStateChange)
		for (const source of this.sources) {
			source.onended = null
			try { source.stop(); source.disconnect() } catch { /* Already ended. */ }
		}
		this.sources.clear()
		this.carry = null
	}

	private fail(error: SpeechServiceError) {
		this.lastFailure = error
		const pending = this.pending
		this.pending = null
		clearTimeout(this.timeout)
		for (const cancel of this.resumeWaiters) cancel()
		this.resumeWaiters.clear()
		this.stopSources()
		this.closeSocket()
		pending?.reject(error)
	}

	cancel() {
		this.generation++
		this.busy = false
		clearTimeout(this.timeout)
		clearTimeout(this.retryTimer)
		this.releaseRetry?.(); this.releaseRetry = null
		for (const cancel of this.resumeWaiters) cancel()
		this.resumeWaiters.clear()
		this.stopSources()
		this.closeSocket()
		const pending = this.pending
		this.pending = null
		pending?.resolve()
	}
}

/** Keep punctuation with the completed segment and never cut a word when possible. */
function segmentEnd(text: string, offset: number) {
	let limit = Math.min(text.length, offset + 260)
	if (limit < text.length && /[\uDC00-\uDFFF]/.test(text.charAt(limit))) limit--
	if (limit === text.length) return limit
	const prefix = text.slice(offset, limit)
	let end = -1
	for (const match of prefix.matchAll(/[.!?。।](?:\s+|$)/g)) if (match.index >= 100) end = offset + match.index + match[0].length
	if (end > offset) return end
	const space = text.lastIndexOf(' ', limit)
	return space > offset ? space + 1 : limit
}
