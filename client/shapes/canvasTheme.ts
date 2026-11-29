import { atom, computed, createTLCurrentUser, DEFAULT_THEME, type TLThemes } from 'tldraw'

function getCanvasColorScheme(): 'light' | 'dark' {
	return typeof document === 'undefined' || document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

const colorScheme = atom('canvas color scheme', getCanvasColorScheme())
const nativeUser = createTLCurrentUser()

export const canvasUser = createTLCurrentUser({
	userPreferences: computed('canvas user preferences', () => ({
		...nativeUser.userPreferences.get(),
		colorScheme: colorScheme.get(),
	})),
	setUserPreferences(preferences) {
		nativeUser.setUserPreferences({
			...preferences,
			colorScheme: nativeUser.userPreferences.get().colorScheme,
		})
	},
})

export function observeCanvasAppearance() {
	const sync = () => colorScheme.set(getCanvasColorScheme())
	sync()
	const observer = new MutationObserver(sync)
	observer.observe(document.documentElement, { attributeFilter: ['class'] })
	return () => observer.disconnect()
}

const { dark } = DEFAULT_THEME.colors

export const canvasThemes: TLThemes = {
	default: {
		...DEFAULT_THEME,
		colors: {
			...DEFAULT_THEME.colors,
			dark: {
				...dark,
				background: '#191919',
				negativeSpace: '#191919',
				blue: { ...dark.blue, solid: '#7494ff', fill: '#7494ff' },
				green: { ...dark.green, solid: '#39b88d', fill: '#39b88d' },
				red: { ...dark.red, solid: '#f06464', fill: '#f06464' },
				violet: { ...dark.violet, solid: '#ce75e4', fill: '#ce75e4' },
			},
		},
	},
}
