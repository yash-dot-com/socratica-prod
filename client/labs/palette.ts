export type LabColorMode = 'light' | 'dark'

export const labPalettes = {
	light: {
		surface: '#fff', border: '#ddd4e9', title: '#26223b', detail: '#625a73',
		graph: {
			surface: '#fcfcfb', border: '#dce2e8', grid: '#e5e9ee', text: '#4c5868',
			axis: '#667587', axisLabel: '#4e4560', trace: '#778495', markerBorder: '#fff',
			series: ['#3157a1', '#087264', '#964918'],
		},
		motion: {
			trace: '#718bc5', guide: '#96949d', support: '#625f70', hatch: '#a19aa9',
			rod: '#2e4f9b', measure: '#9b6424', text: '#555269', body: '#3763ba', bodyBorder: '#f9f7f2',
		},
	},
	dark: {
		surface: '#242424', border: '#414141', title: '#eee', detail: '#bebebe',
		graph: {
			surface: '#1b1b1b', border: '#414141', grid: '#343434', text: '#c8c8c8',
			axis: '#a0a0a0', axisLabel: '#d8d8d8', trace: '#ababab', markerBorder: '#1b1b1b',
			series: ['#a8beff', '#84d8c1', '#efb086'],
		},
		motion: {
			trace: '#8ca7ef', guide: '#969696', support: '#bdbdbd', hatch: '#8f8f8f',
			rod: '#adc3ff', measure: '#e4b070', text: '#d6d6d6', body: '#84a9ff', bodyBorder: '#191919',
		},
	},
}
