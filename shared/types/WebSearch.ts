export interface WebSearchSource {
	title: string
	url: string
	description: string
}

export type WebSearchResult =
	| { status: 'complete'; sources: WebSearchSource[] }
	| { status: 'unavailable' | 'failed' }

export function webSourceUrl(value: string): URL | undefined {
	try {
		const url = new URL(value)
		if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password) return url
	} catch {}
	return undefined
}

export function webSourceKey(value: string): string | undefined {
	const url = webSourceUrl(value)
	if (!url) return undefined
	url.hash = ''
	for (const key of [...url.searchParams.keys()]) {
		if (key.startsWith('utm_')) url.searchParams.delete(key)
	}
	return url.href
}
