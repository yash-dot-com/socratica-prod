export interface TypesetMath {
	svg: string
	width: number
	height: number
	baseline: number
	error?: string
}

const cache = new Map<string, Promise<TypesetMath>>()
let backend: Promise<typeof import('./mathjaxBackend')> | undefined
let queue: Promise<unknown> = Promise.resolve()
let lastYield = 0

export function escapeXml(text: string) {
	return text.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character]!)
}

/** Complete expressions only; the renderer is lazy-loaded, cached, and shared across editors. */
export function typesetMath(latex: string, fontSize = 28, text = latex): Promise<TypesetMath> {
	const key = JSON.stringify([latex, fontSize, text])
	const cached = cache.get(key)
	if (cached) return cached
	const task = queue.then(async () => {
		// A page of uncached equations must not monopolize the microtask queue.
		if (performance.now() - lastYield >= 8) {
			await new Promise<void>((resolve) => setTimeout(resolve, 0))
			lastYield = performance.now()
		}
		try {
			backend ??= import('./mathjaxBackend').catch((error) => { backend = undefined; throw error })
			return await (await backend).renderMath(latex, fontSize)
		} catch (error) {
			// Keep an invalid expression inside its measured box. The spoken alternative
			// remains the accessible name, even when it is a full sentence.
			const source = latex.trim() || text
			const lines = source.replace(/\s+/g, ' ').match(/.{1,32}/gu) ?? ['?']
			const width = Math.ceil(Math.max(...lines.map(line => Array.from(line).length)) * fontSize * 0.64) + 8
			const height = lines.length * fontSize * 1.4 + 4
			const rows = lines.map((line, index) => `<text x="4" y="${fontSize + index * fontSize * 1.4}">${escapeXml(line)}</text>`).join('')
			return { width, height, baseline: fontSize,
				svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" overflow="hidden"><g font-family="monospace" font-size="${fontSize}" fill="currentColor">${rows}</g></svg>`,
				error: error instanceof Error ? error.message : 'This expression could not be typeset.',
			}
		}
	})
	queue = task.catch(() => undefined)
	cache.set(key, task)
	if (cache.size > 256) cache.delete(cache.keys().next().value!)
	return task
}
