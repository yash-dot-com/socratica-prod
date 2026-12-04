import { DefaultColorStyle, type Editor, type TLDefaultColorStyle, type TLShape } from 'tldraw'

// One registered style keeps the notebook schema stable. Each shape owns its RGB value.
export const customColorStyle = 'custom' as TLDefaultColorStyle
export const defaultCustomColor = '#3478f6'
export const isHexColor = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

export function shapeColor(shape: TLShape) {
	return 'color' in shape.props && shape.props.color === customColorStyle && isHexColor(shape.meta.customColor)
		? shape.meta.customColor : undefined
}

export function penColor(editor: Editor) {
	const hex = editor.getInstanceState().meta.customColor
	return isHexColor(hex) ? hex : defaultCustomColor
}

export function selectedColorShapes(editor: Editor) {
	const shapes: TLShape[] = []
	function collect(shape: TLShape) {
		if (shape.type === 'group') editor.getSortedChildIdsForParent(shape).forEach(id => collect(editor.getShape(id)!))
		else if ('color' in shape.props) shapes.push(shape)
	}
	editor.getSelectedShapes().forEach(collect)
	return shapes
}

export function applyCustomColor(editor: Editor, hex: string) {
	if (!isHexColor(hex) || editor.getIsReadonly()) return
	editor.markHistoryStoppingPoint('set custom color')
	editor.run(() => {
		editor.updateInstanceState({ meta: { ...editor.getInstanceState().meta, customColor: hex } })
		editor.setStyleForNextShapes(DefaultColorStyle, customColorStyle)
		editor.setStyleForSelectedShapes(DefaultColorStyle, customColorStyle)
		for (const shape of selectedColorShapes(editor)) {
			if ('color' in shape.props && shape.props.color === customColorStyle && !editor.isShapeOrAncestorLocked(shape)) {
				editor.updateShape({ id: shape.id, type: shape.type, meta: { customColor: hex } })
			}
		}
	})
}

export function customStroke(shape: TLShape) {
	const hex = shapeColor(shape)
	return hex ? { strokeColor: hex } : {}
}

export function customStrokeAndFill(shape: TLShape) {
	const hex = shapeColor(shape)
	if (!hex) return {}
	const fill = 'fill' in shape.props ? shape.props.fill : 'none'
	return {
		strokeColor: hex, patternFillFallbackColor: hex,
		...(fill === 'fill' || fill === 'lined-fill' || fill === 'solid' ? { fillColor: hex } : {}),
	}
}

export function noteInk(hex: string) {
	const rgb = [1, 3, 5].map(i => {
		const value = parseInt(hex.slice(i, i + 2), 16) / 255
		return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
	})
	return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2] > .179 ? '#101010' : '#ffffff'
}
