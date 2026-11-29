import type { TLDefaultColorStyle } from 'tldraw'

type DiagramSwatch = readonly [stroke: string, tint: string, fill: string]

export const diagramPalettes = {
	light: {
		black: ['#1d1d1d', '#ebedf0', '#dce0e6'],
		grey: ['#667180', '#e8ebf0', '#d8dfe8'],
		blue: ['#58749f', '#d9e8fa', '#c9def6'],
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
		grey: ['#a8b3c5', '#30353e', '#3b424d'],
		blue: ['#9bb9e0', '#293b53', '#344967'],
		'light-blue': ['#9ac7d7', '#253c47', '#305260'],
		green: ['#92c6ae', '#243f36', '#2f4d42'],
		'light-green': ['#b0cb9c', '#303e2a', '#42543a'],
		orange: ['#e6b483', '#46372c', '#563e2b'],
		yellow: ['#ddd092', '#433d29', '#52482d'],
		red: ['#e7a6b0', '#453035', '#583b45'],
		'light-red': ['#e8ad9c', '#47332f', '#5a423a'],
		violet: ['#c5afe1', '#3d3450', '#493b62'],
		'light-violet': ['#cbc0e3', '#3a3548', '#4b4260'],
	},
} as const satisfies Record<'light' | 'dark', Partial<Record<TLDefaultColorStyle, DiagramSwatch>>>
