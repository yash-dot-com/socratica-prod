import type { TLDefaultColorStyle, TLShape } from 'tldraw'

type DiagramSwatch = readonly [stroke: string, tint: string, fill: string]

export const diagramPalettes = {
	light: {
		black: ['#1d1d1d', '#ebedf0', '#dce0e6'],
		grey: ['#667180', '#e8ebf0', '#d8dfe8'],
		blue: ['#3a58ac', '#e2e9fc', '#d6e1f9'],
		'light-blue': ['#4d7385', '#d7eef4', '#c5e4ed'],
		green: ['#427961', '#d9efe5', '#c8e7d8'],
		'light-green': ['#607a43', '#e4eccf', '#d6e6be'],
		orange: ['#9a623b', '#f8e4ce', '#f2d6b8'],
		yellow: ['#816a31', '#f5edc8', '#eee1ad'],
		red: ['#985469', '#f6dfe6', '#efceda'],
		'light-red': ['#a05b4b', '#f5ddd4', '#f1d1c5'],
		violet: ['#78648f', '#e8e1f5', '#ded2ef'],
		'light-violet': ['#73678e', '#eee7f6', '#e3d9ef'],
	},
	dark: {
		black: ['#f2f2f2', '#2c3036', '#3b424d'],
		grey: ['#9398b0', '#33373d', '#3b424d'],
		blue: ['#7394ff', '#262d3f', '#2a3148'],
		'light-blue': ['#9ac7d7', '#253c47', '#305260'],
		green: ['#92c6ae', '#243f36', '#2f4d42'],
		'light-green': ['#b0cb9c', '#303e2a', '#42543a'],
		orange: ['#ff8a43', '#46372c', '#563e2b'],
		yellow: ['#ddd092', '#433d29', '#52482d'],
		red: ['#e7a6b0', '#453035', '#583b45'],
		'light-red': ['#e8ad9c', '#47332f', '#5a423a'],
		violet: ['#c5afe1', '#3d3450', '#493b62'],
		'light-violet': ['#cbc0e3', '#3a3548', '#4b4260'],
	},
} as const satisfies Record<'light' | 'dark', Partial<Record<TLDefaultColorStyle, DiagramSwatch>>>

// Marker outlines, light washes and stronger fills for tutor illustrations.
// The standard swatches above still belong to the learner's own tools.
const tutorMarkers = {
	light: {
		blue: ['#2758df', '#d0e0ff', '#92b4ff'], 'light-blue': ['#007aa9', '#bfefff', '#79daf4'],
		green: ['#00825a', '#b8f2d7', '#68dda9'], 'light-green': ['#53820d', '#ddf6ac', '#b3e675'],
		orange: ['#c25213', '#ffdeab', '#ffb264'], yellow: ['#966800', '#fff0a3', '#ffdc58'],
		red: ['#cb385b', '#ffd4df', '#fc99b3'], 'light-red': ['#c34d38', '#ffd9c9', '#ffa58a'],
		violet: ['#7751d0', '#e6d7ff', '#c4a5fd'], 'light-violet': ['#ae3fa4', '#fbd6f4', '#f1a6de'],
	},
	dark: {
		blue: ['#85a8ff', '#243c72', '#344e87'], 'light-blue': ['#58d5ff', '#173e54', '#205575'],
		green: ['#57e3ac', '#164438', '#215c48'], 'light-green': ['#b8ed68', '#31451f', '#405925'],
		orange: ['#ffab62', '#54351e', '#704421'], yellow: ['#f7d656', '#493f1b', '#5e4d1c'],
		red: ['#ff869f', '#532d40', '#72384c'], 'light-red': ['#ffa489', '#543327', '#714435'],
		violet: ['#c1a0ff', '#3c2e58', '#543d79'], 'light-violet': ['#f99ce3', '#4c2d49', '#653a60'],
	},
} as const satisfies Record<'light' | 'dark', Partial<Record<TLDefaultColorStyle, DiagramSwatch>>>

export function tutorDrawingColors(shape: TLShape, mode: 'light' | 'dark') {
	if (shape.meta.tutorInk !== true || !('color' in shape.props)) return {}
	const color = shape.props.color
	const palette = tutorMarkers[mode]
	if (!Object.hasOwn(palette, color)) return {}
	const [stroke, tint, fill] = palette[color as keyof typeof palette]
	const style = 'fill' in shape.props ? shape.props.fill : 'none'
	return {
		strokeColor: stroke, patternFillFallbackColor: tint,
		...(style === 'solid' && { fillColor: tint }),
		...((style === 'fill' || style === 'lined-fill') && { fillColor: fill }),
	}
}
