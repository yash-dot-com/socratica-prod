import { ArrowShapeUtil, DrawShapeUtil, HighlightShapeUtil, NoteShapeUtil, TextShapeUtil, type TLDefaultSizeStyle, type TLTheme } from 'tldraw'
import { ConnectedLineShapeUtil } from './lineConnections'
import { BoardGeoShapeUtil } from '../tools/SquareTool'
import { customStroke, customStrokeAndFill, noteInk, shapeColor } from './customColor'
import { tutorDrawingColors } from './diagramPalette'

export const textSizePercent = { s: 100, m: 125, l: 150, xl: 200 } satisfies Record<TLDefaultSizeStyle, number>

// The native small preset is 18 px in the board's 16 px theme.
export function baseTextSize(theme: TLTheme) { return theme.fontSize * 1.125 }

export const styledBoardShapes = [
	DrawShapeUtil.configure({ getCustomDisplayValues: (_, shape, _theme, mode) => ({ ...tutorDrawingColors(shape, mode), ...customStrokeAndFill(shape) }) }),
	ArrowShapeUtil.configure({ getCustomDisplayValues: (_, shape, _theme, mode) => ({ ...tutorDrawingColors(shape, mode), ...customStrokeAndFill(shape) }) }),
	ConnectedLineShapeUtil.configure({ getCustomDisplayValues: (_, shape, _theme, mode) => ({ ...tutorDrawingColors(shape, mode), ...customStroke(shape) }) }),
	HighlightShapeUtil.configure({ getCustomDisplayValues: (_, shape) => customStroke(shape) }),
	TextShapeUtil.configure({
		getCustomDisplayValues: (_editor, shape, theme) => ({
			...(shapeColor(shape) && { color: shapeColor(shape) }),
			...(shape.meta.percentageTextSize ? { fontSize: baseTextSize(theme) * textSizePercent[shape.props.size] / 100 } : {}),
		}),
	}),
	NoteShapeUtil.configure({
		getCustomDisplayValues: (_editor, shape, theme) => {
			// The note tool measures its placement preview before creating a shape record.
			if (!shape.meta) return {}
			const hex = shapeColor(shape)
			return {
				...(hex && { noteBackgroundColor: hex, ...(shape.props.labelColor === 'black' && { labelColor: noteInk(hex) }) }),
				...(shape.meta.percentageTextSize ? { labelFontSize: baseTextSize(theme) * textSizePercent[shape.props.size] / 100 } : {}),
			}
		},
	}),
	BoardGeoShapeUtil.configure({
		getCustomDisplayValues: (_editor, shape, theme, mode) => ({
			...tutorDrawingColors(shape, mode),
			...customStrokeAndFill(shape),
			...(shape.meta.percentageTextSize ? { labelFontSize: baseTextSize(theme) * textSizePercent[shape.props.size] / 100 } : {}),
		}),
	}),
]
