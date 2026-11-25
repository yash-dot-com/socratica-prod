import type { ModelMessage } from 'ai'
import type { Environment } from '../environment'

export async function* streamDesktopTutor(env: Environment, system: string, messages: ModelMessage[], signal?: AbortSignal) {
	if (!env.DESKTOP_TUTOR || !env.DESKTOP_TUTOR_TOKEN) throw new Error('The Codex tutor is available in the macOS app.')
	const input: Array<{ type: 'text'; text: string; text_elements: [] } | { type: 'image'; url: string }> = []
	for (const message of messages) {
		if (message.role !== 'user' && message.role !== 'assistant') continue
		const items = typeof message.content === 'string' ? [{ type: 'text' as const, text: message.content }] : message.content
		for (const item of items) {
			if (item.type === 'text') input.push({ type: 'text', text: `${message.role}: ${item.text}`, text_elements: [] })
			if (item.type === 'image' && typeof item.image === 'string' && item.image.startsWith('data:image/')) {
				input.push({ type: 'image', url: item.image })
			}
		}
	}
	const response = await env.DESKTOP_TUTOR.fetch('http://socratica.internal/private/desktop-tutor', {
		method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.DESKTOP_TUTOR_TOKEN}` },
		body: JSON.stringify({ system, input }), signal,
	})
	if (!response.ok || !response.body) throw new Error('The local Codex tutor is unavailable.')
	const reader = response.body.getReader()
	const decoder = new TextDecoder()
	let buffer = ''
	try {
		while (true) {
			const { value, done } = await reader.read()
			if (done) break
			buffer += decoder.decode(value, { stream: true })
			for (let newline = buffer.indexOf('\n'); newline >= 0; newline = buffer.indexOf('\n')) {
				const { text, error } = JSON.parse(buffer.slice(0, newline))
				buffer = buffer.slice(newline + 1)
				if (typeof error === 'string') throw new Error(error)
				if (typeof text === 'string') yield text
			}
		}
	} finally { await reader.cancel().catch(() => {}) }
}
