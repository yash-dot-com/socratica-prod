import type { VoiceLanguage } from '../../shared/types/Voice'
import type { Environment } from '../environment'

const voices: Record<VoiceLanguage, string> = {
	'en-IN': 'Kaveri', 'hi-IN': 'Nalini', 'mr-IN': 'Zahira', 'ta-IN': 'Asmita',
	'te-IN': 'Suhana', 'kn-IN': 'Saanvi', 'ml-IN': 'Reshma', 'bn-IN': 'Kirra',
	'gu-IN': 'Falak', 'pa-IN': 'Mehuli',
}

export function gnaniConnection(env: Environment, channel: 'stt' | 'tts', language: VoiceLanguage) {
	return {
		url: channel === 'stt' ? 'https://api.vachana.ai/stt/v3/stream' : 'https://api.vachana.ai/api/v1/tts',
		headers: { Upgrade: 'websocket', 'x-api-key-id': env.GNANI_API_KEY!,
			...(channel === 'stt' ? {
				model: env.GNANI_STT_MODEL || 'prisma-v2.5', language_code: language,
				'x-sample-rate': '16000', format: 'transcribe', 'x-min-silence-ms': '800',
				'x-min-speech-ms': '250', 'x-idle-timeout-sec': '900',
			} : {}),
		},
	}
}

function decode(audio: string) {
	return Uint8Array.from(atob(audio), (char) => char.charCodeAt(0))
}

function encode(bytes: Uint8Array) {
	let binary = ''
	for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
	return btoa(binary)
}

/** One complete mono PCM16 WAV, not a concatenation of independently headed chunks. */
export function pcmWav(chunks: Uint8Array[], length: number) {
	if (!length || length % 2) throw new Error('Invalid PCM audio length.')
	const bytes = new Uint8Array(44 + length)
	const view = new DataView(bytes.buffer)
	function label(offset: number, value: string) { for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i) }
	label(0, 'RIFF'); view.setUint32(4, length + 36, true); label(8, 'WAVE'); label(12, 'fmt ')
	view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
	view.setUint32(24, 24000, true); view.setUint32(28, 48000, true)
	view.setUint16(32, 2, true); view.setUint16(34, 16, true); label(36, 'data'); view.setUint32(40, length, true)
	let offset = 44
	for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length }
	if (offset !== bytes.length) throw new Error('Invalid PCM audio length.')
	return bytes
}

/** Only translates the existing browser protocol. Each socket owns all buffers and timers. */
export class GnaniAdapter {
	private pcm = new Uint8Array(0)
	private oldestAudio = 0
	private pacing: ReturnType<typeof setInterval> | undefined
	private chunks: Uint8Array[] = []
	private audioLength = 0
	private text = ''
	private characters = 0
	private synthesizing = false
	private disposed = false
	private ready = false

	constructor(private channel: 'stt' | 'tts', private language: VoiceLanguage,
		private env: Environment, private upstream: (data: string | Uint8Array) => void,
		private client: (message: object) => void, private fail: (message: string, code?: string, retryable?: boolean) => void) {}

	connected() {
		if (this.ready || this.disposed) return
		this.ready = true
		this.client({ type: 'proxy.ready', channel: this.channel, sampleRate: this.channel === 'stt' ? 16000 : 24000 })
	}

	fromClient(message: any) {
		if (this.disposed) return
		if (!this.ready) throw new Error('Speech provider is not ready.')
		if (this.channel === 'stt') {
			if (message.event === 'ping') return // Gnani does not document a JSON ping control frame.
			if (message.event !== 'audio_input' || typeof message.audio !== 'string' || message.audio.length > 64000) throw new Error('Invalid microphone message.')
			const bytes = decode(message.audio)
			if (!bytes.length || bytes.length % 2 || this.pcm.length + bytes.length > 6400) throw new Error('Microphone audio exceeded its buffer limit.')
			const pending = new Uint8Array(this.pcm.length + bytes.length)
			pending.set(this.pcm); pending.set(bytes, this.pcm.length)
			if (!this.pcm.length) this.oldestAudio = Date.now()
			this.pcm = pending
			// Browser capture stays at 50 ms for Sarvam. Never burst the reframed Gnani packets.
			this.pacing ??= setInterval(() => {
				try {
					if (this.pcm.length && Date.now() - this.oldestAudio > 200) throw new Error('Microphone audio fell behind. Please repeat your question.')
					if (this.pcm.length < 1024) return
					this.upstream(this.pcm.slice(0, 1024))
					this.pcm = this.pcm.slice(1024)
					this.oldestAudio += 32
				} catch { this.fail('Microphone audio fell behind. Please reconnect and repeat your question.', 'AUDIO_BACKLOG') }
			}, 32)
			return
		}
		if (message.type === 'ping') return
		if (message.type === 'text' && typeof message.data?.text === 'string' && message.data.text.length > 0) {
			if (this.synthesizing || this.characters + message.data.text.length > 2000) throw new Error('Invalid speech segment or session budget exceeded.')
			this.characters += message.data.text.length
			this.text += message.data.text
		} else if (message.type === 'flush' && this.text && !this.synthesizing) {
			this.synthesizing = true
			this.upstream(JSON.stringify({ text: this.text, model: 'timbre-v2.5',
				voice: this.env.GNANI_TTS_VOICE || voices[this.language], language: this.language, speed: 0.95,
				audio_config: { sample_rate: 24000, num_channels: 1, sample_width: 2, encoding: 'linear_pcm', container: 'raw' },
			}))
			this.text = ''
		} else throw new Error('Invalid narration message.')
	}

	fromProvider(message: any) {
		if (this.disposed) return
		if (message.type === 'error') {
			const redact = (value: unknown) => String(value).replaceAll(this.env.GNANI_API_KEY!, '[redacted]').slice(0, 600)
			const text = redact(message.message || 'Gnani speech failed.')
			this.client({ type: 'error', event: 'error', data: { message: text, code: redact(message.error || message.code || 'GNANI_ERROR'),
				request_id: message.request_id ? redact(message.request_id) : undefined } })
			this.fail('Gnani speech failed. Please reconnect.', 'GNANI_ERROR')
			return
		}
		if (this.channel === 'stt') {
			if (message.type === 'connected') this.connected()
			else if (message.type === 'speech_start') this.client({ event: 'vad.speech_start' })
			else if (message.type === 'transcript' && typeof message.text === 'string') this.client({ event: 'transcript.final', text: message.text })
			return // processing is an end-of-speech signal, not a partial transcript.
		}
		if (!this.synthesizing) return
		if (message.type === 'audio' || message.type === 'complete') {
			if (typeof message.data?.audio === 'string' && message.data.audio) {
				if (message.data.audio.length > 8 * 1024 * 1024) throw new Error('Speech audio packet was too large.')
				const bytes = decode(message.data.audio)
				this.audioLength += bytes.length
				if (this.audioLength > 24000 * 2 * 120) throw new Error('Speech audio exceeded its buffer limit.')
				this.chunks.push(bytes)
			}
			if (message.type === 'complete' || message.data?.is_final === true) {
				const wav = pcmWav(this.chunks, this.audioLength)
				this.chunks = []; this.audioLength = 0; this.synthesizing = false
				this.client({ type: 'audio', data: { audio: encode(wav) } })
				this.client({ type: 'event', data: { event_type: 'final' } })
			}
		}
	}

	dispose() {
		this.disposed = true
		clearInterval(this.pacing)
		this.pcm = new Uint8Array(0); this.chunks = []; this.audioLength = 0; this.text = ''
	}
}

export async function gnaniVoice(env: Environment, channel: 'stt' | 'tts', language: VoiceLanguage): Promise<Response> {
	const connection = gnaniConnection(env, channel, language)
	let response: Response
	try { response = await fetch(connection.url, { headers: connection.headers }) }
	catch { return Response.json({ error: 'Could not connect to Gnani. Please try again.' }, { status: 502 }) }
	const pair = new WebSocketPair()
	const server = pair[1]
	server.accept()
	const upstream = response.webSocket
	if (!upstream || response.status !== 101) {
		server.send(JSON.stringify({ type: 'proxy.error', message: 'Gnani rejected the speech session. Check credentials, model access and quota.',
			code: `SPEECH_HTTP_${response.status}`, status: response.status,
			requestId: response.headers.get('x-request-id')?.replaceAll(env.GNANI_API_KEY!, '[redacted]').slice(0, 600),
			retryable: response.status >= 500 || response.status === 408 || response.status === 429 }))
		server.close(1008, 'Speech provider rejected the session')
		return new Response(null, { status: 101, webSocket: pair[0] })
	}
	upstream.accept()
	let closed = false
	let expiry: ReturnType<typeof setTimeout>
	let startup: ReturnType<typeof setTimeout>
	function close() {
		if (closed) return
		closed = true
		clearTimeout(expiry); clearTimeout(startup); adapter.dispose()
		try { server.close(1000, 'Voice connection closed') } catch { /* Already closed. */ }
		try { upstream!.close(1000, 'Client disconnected') } catch { /* Already closed. */ }
	}
	function fail(message: string, code = 'SPEECH_CONNECTION', retryable = true) {
		if (closed) return
		try { server.send(JSON.stringify({ type: 'proxy.error', message, code, retryable })) } finally { close() }
	}
	const adapter = new GnaniAdapter(channel, language, env, (data) => {
		if (upstream.bufferedAmount > 6400 && channel === 'stt') throw new Error('Upstream audio fell behind.')
		upstream.send(data)
	}, (message) => { if (!closed) server.send(JSON.stringify(message)) }, fail)
	upstream.addEventListener('message', (event) => {
		if (closed) return
		try {
			if (typeof event.data !== 'string' || event.data.length > 8 * 1024 * 1024) throw new Error('Invalid provider message.')
			const message = JSON.parse(event.data)
			if (message.type === 'connected') clearTimeout(startup)
			adapter.fromProvider(message)
		} catch { fail('Could not read Gnani speech audio or response.', 'SPEECH_PROTOCOL', false) }
	})
	upstream.addEventListener('error', () => fail('The Gnani connection was interrupted. Please reconnect.'))
	upstream.addEventListener('close', () => fail('Gnani ended the session. Please reconnect.'))
	server.addEventListener('close', close)
	server.addEventListener('error', close)
	server.addEventListener('message', (event) => {
		if (closed) return
		try {
			if (typeof event.data !== 'string' || event.data.length > 100000) throw new Error('Invalid voice message.')
			const message = JSON.parse(event.data)
			if (channel === 'stt' && message.event === 'end') { close(); return }
			adapter.fromClient(message)
		} catch { fail('Could not process the voice message.', 'INVALID_VOICE_MESSAGE', false) }
	})
	expiry = setTimeout(close, channel === 'stt' ? 15 * 60 * 1000 : 30 * 60 * 1000)
	if (channel === 'stt') startup = setTimeout(() => fail('Gnani recognition did not become ready.', 'SPEECH_TIMEOUT'), 10000)
	else adapter.connected()
	return new Response(null, { status: 101, webSocket: pair[0] })
}
