import { atom, computed, createTLCurrentUser, DEFAULT_THEME, type TLThemeColors, type TLThemes } from 'tldraw'
import { applyAppearance, readAppearance } from '../appearance'
import { diagramPalettes } from './diagramPalette'
import { defaultCustomColor } from './customColor'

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
	const syncAcrossWindows = (event: StorageEvent) => {
		if (event.key === 'socratica:appearance') applyAppearance(readAppearance())
	}
	window.addEventListener('storage', syncAcrossWindows)
	return () => { observer.disconnect(); window.removeEventListener('storage', syncAcrossWindows) }
}

export const notePaper = {
	black: '#fff0a0', grey: '#e5e3db', yellow: '#ffe471', orange: '#ffc493',
	red: '#ffacb8', 'light-red': '#ffd0c7', green: '#a1dfb6', 'light-green': '#d4ed9e',
	blue: '#a3cfff', 'light-blue': '#b6edf4', violet: '#c5b1f5', 'light-violet': '#e5cef8',
}

function canvasColors(mode: 'light' | 'dark'): TLThemeColors {
	const colors = { ...DEFAULT_THEME.colors[mode] }
	const palette = diagramPalettes[mode]
	for (const name of Object.keys(palette) as (keyof typeof palette)[]) {
		const [stroke, tint, fill] = palette[name]
		colors[name] = { ...colors[name], solid: stroke, semi: tint, fill, linedFill: fill, noteFill: notePaper[name], noteText: '#29272a' }
	}
	return { ...colors, ['custom' as string]: { ...colors.blue, solid: defaultCustomColor } }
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
