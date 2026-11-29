import { atom, computed, createTLCurrentUser, DEFAULT_THEME, type TLThemeColors, type TLThemes } from 'tldraw'
import { diagramPalettes } from './diagramPalette'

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

function canvasColors(mode: 'light' | 'dark'): TLThemeColors {
	const colors = { ...DEFAULT_THEME.colors[mode] }
	const palette = diagramPalettes[mode]
	for (const name of Object.keys(palette) as (keyof typeof palette)[]) {
		const [stroke, tint, fill] = palette[name]
		colors[name] = { ...colors[name], solid: stroke, semi: tint, fill, linedFill: fill, noteFill: fill }
	}
	return colors
}

export const canvasThemes: TLThemes = {
	default: {
		...DEFAULT_THEME,
		colors: {
			light: canvasColors('light'),
			dark: {
				...canvasColors('dark'),
				background: '#191919',
				negativeSpace: '#191919',
			},
		},
	},
}
