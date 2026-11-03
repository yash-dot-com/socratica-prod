import { SpeechServiceError } from './errors'
import type { VoiceLanguage } from '../../shared/types/Voice'

export function openVoiceSocket(channel: 'stt' | 'tts', language: VoiceLanguage,
	onMessage: (message: any) => void, onFailure: (error: Error) => void) {
	const url = new URL('/api/voice', window.location.href)
	url.protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
	url.searchParams.set('channel', channel)
	url.searchParams.set('language', language)
	const socket = new WebSocket(url)
	let ready = false
	let intentional = false
	let settleReady: (value: WebSocket) => void
	let failReady: (error: Error) => void
	const promise = new Promise<WebSocket>((resolve, reject) => { settleReady = resolve; failReady = reject })
	const timer = setTimeout(() => fail(new Error('Speech connection timed out. Please try again.')), 15000)
	function fail(error: Error) {
		if (intentional) return
		intentional = true
		clearTimeout(timer)
		failReady(error)
		try { socket.close() } catch { /* Not open yet. */ }
		onFailure(error)
	}
	socket.onmessage = (event) => {
		if (intentional) return
		try {
			const message = JSON.parse(event.data)
			if (message.type === 'proxy.ready') {
				ready = true; clearTimeout(timer); settleReady(socket)
			} else if (message.type === 'proxy.error') fail(new SpeechServiceError(message.message || 'Speech connection failed.', message.code, message.retryable !== false, message.requestId, message.status))
			else onMessage(message)
		} catch (error) { fail(error instanceof Error ? error : new Error('Invalid speech response.')) }
	}
	socket.onerror = () => fail(new Error('Could not connect to Sarvam speech. Check the server configuration and your connection.'))
	socket.onclose = () => { if (!intentional) fail(new Error('Speech connection closed. Please restart hands-free mode.')) }
	// Attach a handler immediately; a caller may still be setting up its microphone.
	void promise.catch(() => undefined)
	return { socket, ready: promise,
		close() { intentional = true; clearTimeout(timer); if (!ready) failReady(new DOMException('Voice stopped.', 'AbortError')); try { socket.close(1000) } catch { /* Already closed. */ } },
	}
}

export function pcmToBase64(buffer: ArrayBuffer) {
	const bytes = new Uint8Array(buffer)
	let text = ''
	for (const byte of bytes) text += String.fromCharCode(byte)
	return btoa(text)
}
