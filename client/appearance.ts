export type Appearance = 'dark' | 'light'

const APPEARANCE_KEY = 'socratica:appearance'

export function readAppearance(fallback: Appearance = 'dark'): Appearance {
	try {
		const saved = localStorage.getItem(APPEARANCE_KEY)
		return saved === 'light' || saved === 'dark' ? saved : fallback
	} catch { return fallback }
}

export function applyAppearance(appearance: Appearance) {
	document.documentElement.classList.toggle('dark', appearance === 'dark')
}

export function saveAppearance(appearance: Appearance) {
	applyAppearance(appearance)
	const url = new URL(location.href)
	if (url.searchParams.has('workspace') && url.searchParams.has('theme')) {
		url.searchParams.set('theme', appearance)
		history.replaceState(history.state, '', url)
	}
	try { localStorage.setItem(APPEARANCE_KEY, appearance) } catch { /* Keep the current session's choice. */ }
}

