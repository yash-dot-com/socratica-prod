import { DEFAULT_VOICE_LANGUAGE, isVoiceLanguage, type VoiceLanguage } from '../../shared/types/Voice'
import type { Environment } from '../environment'
import { voiceProvider } from '../voice/provider'
import { gnaniVoice } from '../voice/gnani'

const FLASH_SPEAKERS: Partial<Record<VoiceLanguage, string>> = {
	'en-IN': 'shubh_en_narration', 'hi-IN': 'ishita_hi_edtech', 'mr-IN': 'mrunal_mr_narration',
	'ta-IN': 'gokul_ta_narration', 'te-IN': 'kavitha_te_narration', 'kn-IN': 'chaitra_kn_narration',
	'bn-IN': 'roopa_bn_conversational', 'gu-IN': 'pooja_gu_conversational', 'pa-IN': 'harpreet_pa_narration',
}

function error(message: string, status: number) {
	return Response.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } })
}

/** Credentials remain in the Worker. Each browser connection owns its upstream socket. */
export async function voice(request: Request, env: Environment): Promise<Response> {
	const url = new URL(request.url)
	const origin = request.headers.get('Origin')
	if (origin && origin !== url.origin) return error('Voice connections must come from this app.', 403)
	if (request.method !== 'GET') return error('Method not allowed.', 405)
	if (url.pathname === '/api/voice/config') {
		try { voiceProvider(env, 'stt'); voiceProvider(env, 'tts') }
		catch (cause) { return error((cause as Error).message, 503) }
		return Response.json({ available: true }, { headers: { 'Cache-Control': 'no-store' } })
	}
	if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return error('A WebSocket connection is required.', 426)
	if (!origin || origin !== url.origin) return error('Voice connections must come from this app.', 403)
	const channel = url.searchParams.get('channel')
	const language = url.searchParams.get('language') ?? DEFAULT_VOICE_LANGUAGE
	if ((channel !== 'stt' && channel !== 'tts') || !isVoiceLanguage(language)) return error('Unsupported voice settings.', 400)
	try {
		if (voiceProvider(env, channel) === 'gnani') return await gnaniVoice(env, channel, language)
	} catch (cause) { return error((cause as Error).message, 503) }
	if (!env.SARVAM_API_KEY) return error('SARVAM_API_KEY is not configured on the server.', 503)

	const flashSpeaker = FLASH_SPEAKERS[language]
	const ttsModel = env.SARVAM_TTS_MODEL || (flashSpeaker && !env.SARVAM_TTS_SPEAKER ? 'bulbul:v4-flash' : 'bulbul:v3')
	const upstreamUrl = new URL(channel === 'stt'
		? 'https://api.sarvam.ai/speech-to-text-realtime/ws'
		: 'https://api.sarvam.ai/text-to-speech/ws')
	if (channel === 'stt') {
		upstreamUrl.search = new URLSearchParams({ model: env.SARVAM_STT_MODEL || 'saaras:v4',
			language_code: language, stream_type: 'balanced', mode: 'transcribe', encoding: 'linear16',
			sample_rate: '16000', endpointing: 'vad', threshold: '0.5', silence_duration_ms: '1000',
			min_speech_duration_ms: '350', prefix_padding_ms: '350',
		}).toString()
	} else {
		upstreamUrl.search = new URLSearchParams({ model: ttsModel, send_completion_event: 'true' }).toString()
	}
	let response: Response
	try {
		response = await fetch(upstreamUrl, { headers: { Upgrade: 'websocket', 'Api-Subscription-Key': env.SARVAM_API_KEY } })
	} catch {
		return error('Could not connect to Sarvam. Please try again.', 502)
	}
	const upstream = response.webSocket
	if (!upstream || response.status !== 101) {
		console.warn('[speech-provider]', { event: 'handshake_failed', channel, status: response.status, requestId: response.headers.get('x-request-id') })
		// Browsers cannot read an HTTP error body from a failed WS handshake.
		// Return diagnostics over an accepted, same-origin socket instead.
		const pair = new WebSocketPair()
		pair[1].accept()
		pair[1].send(JSON.stringify({ type: 'proxy.error',
			message: response.status === 401 || response.status === 403 ? 'The speech provider rejected authentication or model access.' : 'The speech provider could not open a session.',
			code: `SPEECH_HTTP_${response.status}`, status: response.status,
			retryable: response.status >= 500 || response.status === 408 || response.status === 429,
			requestId: response.headers.get('x-request-id') ?? undefined,
		}))
		pair[1].close(1008, 'Speech provider rejected the session')
		return new Response(null, { status: 101, webSocket: pair[0] })
	}
	upstream.accept()
	const pair = new WebSocketPair()
	const client = pair[0]
	const server = pair[1]
	server.accept()
	let closed = false
	let ttsCharacters = 0
	let expiry: ReturnType<typeof setTimeout> | undefined
	function close(code = 1000, reason = 'Voice connection closed') {
		if (closed) return
		closed = true
		clearTimeout(expiry)
		try { server.close(code, reason) } catch { /* Already closed. */ }
		try { upstream!.close(1000, 'Client disconnected') } catch { /* Already closed. */ }
	}
	function fail(message: string, code = 'SPEECH_CONNECTION', retryable = true) {
		if (closed) return
		try { server.send(JSON.stringify({ type: 'proxy.error', message, code, retryable })) } finally { close(1011, 'Speech connection failed') }
	}
	upstream.addEventListener('message', (event) => {
		if (closed) return
		if (typeof event.data !== 'string') { fail('Unexpected speech response format.'); return }
		try {
			const frame = JSON.parse(event.data)
			if (frame.type === 'error' || frame.event === 'error') {
				const data = frame.data ?? frame.error ?? frame
				const message = String(data.message ?? frame.message ?? 'Speech provider error.').slice(0, 600).replaceAll(env.SARVAM_API_KEY!, '[redacted]')
				const code = String(data.code ?? frame.code ?? 'PROVIDER_ERROR').slice(0, 100)
				const requestId = data.request_id ?? data.requestId ?? frame.request_id
				console.warn('[speech-provider]', { channel, code, requestId, message })
				server.send(JSON.stringify({ type: 'error', event: frame.event, data: { message, code, request_id: requestId, status: data.status_code ?? data.status } }))
			} else server.send(event.data)
		} catch { fail('Could not read the speech provider response.', 'SPEECH_PROTOCOL') }
	})
	upstream.addEventListener('error', () => fail('The Sarvam connection was interrupted. Please restart hands-free mode.'))
	upstream.addEventListener('close', (event) => {
		if (!closed) fail(event.code >= 4000 || event.code === 1003
			? 'Sarvam ended the session. Check speech model access, API settings and quota.'
			: 'The speech connection ended. Please restart hands-free mode.')
	})
	server.addEventListener('close', () => close())
	server.addEventListener('error', () => close())
	server.addEventListener('message', (event) => {
		if (closed) return
		try {
			if (typeof event.data !== 'string' || event.data.length > 100000) throw new Error('Invalid voice message.')
			const message = JSON.parse(event.data)
			if (channel === 'stt') {
				if (message.event === 'audio_input' && typeof message.audio === 'string' && message.audio.length <= 64000) {
					upstream!.send(JSON.stringify({ event: 'audio_input', audio: message.audio }))
				} else if (message.event === 'ping') upstream!.send('{"event":"ping"}')
				else if (message.event === 'end') { upstream!.send('{"event":"end"}'); close() }
				else throw new Error('Invalid microphone message.')
			} else {
				if (message.type === 'text' && typeof message.data?.text === 'string' && message.data.text.length > 0 && message.data.text.length <= 2500) {
					if (ttsCharacters + message.data.text.length > 2000) {
						fail('The speech segment exceeded its session budget.', 'TTS_SESSION_LIMIT', false)
						return
					}
					ttsCharacters += message.data.text.length
					upstream!.send(JSON.stringify({ type: 'text', data: { text: message.data.text } }))
				} else if (message.type === 'flush' || message.type === 'ping') upstream!.send(JSON.stringify({ type: message.type }))
				else throw new Error('Invalid narration message.')
			}
		} catch { fail('Could not process the voice message.', 'INVALID_VOICE_MESSAGE', false) }
	})
	if (channel === 'tts') {
		const speaker = env.SARVAM_TTS_SPEAKER || (ttsModel === 'bulbul:v4-flash' ? flashSpeaker : ttsModel === 'bulbul:v3' ? 'shubh' : undefined)
		upstream.send(JSON.stringify({ type: 'config', data: {
			language_code: language, pace: 0.95, speech_sample_rate: 24000,
			output_audio_codec: 'linear16', min_buffer_size: 30, max_chunk_length: 180,
			...(speaker ? { speaker } : {}),
		} }))
	}
	expiry = setTimeout(() => close(1000, 'Session time limit reached. Restart to continue.'), 30 * 60 * 1000)
	server.send(JSON.stringify({ type: 'proxy.ready', channel, sampleRate: channel === 'tts' ? 24000 : 16000 }))
	return new Response(null, { status: 101, webSocket: client })
}
