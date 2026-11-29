import type { TextStreamPart, ToolSet } from 'ai'
import { z } from 'zod'
import { webSourceKey, type WebSearchResult, type WebSearchSource } from '../../shared/types/WebSearch'

export type PublishSearch = (result: WebSearchResult) => Promise<void>

export type DesktopStreamPart = { type: 'text-delta'; text: string } | { type: 'source'; sourceType: 'url'; url: string; title?: string }
export async function* streamSearchText(parts: AsyncIterable<TextStreamPart<ToolSet> | DesktopStreamPart>, publish?: PublishSearch) {
	const citations = new Map<string, WebSearchSource>()
	const found = new Map<string, WebSearchSource>()
	let reply = ''
	let searchFailed = false
	try {
		for await (const part of parts) {
			if (part.type === 'text-delta') {
				if (publish) reply += part.text
				yield part.text
			}
			else if (part.type === 'error') throw part.error
			else if (part.type === 'abort') return
			else if (!publish) continue
			else if (part.type === 'tool-error' && part.toolName === 'web_search') searchFailed = true
			else if (part.type === 'source' && part.sourceType === 'url') {
				addSource(citations, part.url, part.title)
			} else if (part.type === 'tool-result' && part.toolName === 'web_search') {
				if (Array.isArray(part.output)) {
					for (const item of part.output) {
						if (item?.type === 'web_search_result' && typeof item.url === 'string') addSource(found, item.url, item.title)
					}
					continue
				}
				const output = searchToolOutput.safeParse(part.output)
				if (!output.success) continue
				for (const source of output.data.sources ?? []) addSource(found, source.url)
				if (output.data.action?.type === 'openPage') addSource(found, output.data.action.url)
			}
		}
	} catch (error) {
		await publish?.({ status: 'failed' })
		throw error
	}
	if (!publish) return
	for (const [key, source] of found) {
		if (!citations.has(key) && reply.includes(key)) citations.set(key, source)
	}
	const sources = citations.size ? citations : found
	await publish(searchFailed && !sources.size ? { status: 'failed' } : { status: 'complete', sources: [...sources.values()].slice(0, 6) })
}

const searchToolOutput = z.object({
	sources: z.array(z.looseObject({ url: z.string().optional() })).optional(),
	action: z.object({ type: z.string(), url: z.string().nullish() }).optional(),
})

function addSource(sources: Map<string, WebSearchSource>, value?: string | null, title?: string) {
	if (!value || value.length > 2048 || sources.size >= 50) return
	const key = webSourceKey(value)
	if (key && !sources.has(key)) {
		sources.set(key, { url: key, title: title?.trim().slice(0, 180) || new URL(key).hostname, description: '' })
	}
}
