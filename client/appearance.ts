export type Appearance = 'dark' | 'light'

const APPEARANCE_KEY = 'socratica:appearance'

export function readAppearance(): Appearance {
	try { return localStorage.getItem(APPEARANCE_KEY) === 'light' ? 'light' : 'dark' }
	catch { return 'dark' }
}

export function applyAppearance(appearance: Appearance) {
	document.documentElement.classList.toggle('dark', appearance === 'dark')
}

export function saveAppearance(appearance: Appearance) {
	localStorage.setItem(APPEARANCE_KEY, appearance)
	applyAppearance(appearance)
}
