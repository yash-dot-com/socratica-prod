import { BaseBoxShapeTool, GeoShapeUtil, type TLGeoShape } from 'tldraw'

export class SquareTool extends BaseBoxShapeTool {
	static override id = 'square'
	override shapeType = 'geo' as const
}

// Store squares as ordinary board rectangles so the tutor and exports can read them.
export class BoardGeoShapeUtil extends GeoShapeUtil {
	override onBeforeCreate(shape: TLGeoShape) {
		const next = super.onBeforeCreate(shape) ?? shape
		if (!this.editor.isIn('square.pointing') || next.meta.annotation) return next
		return { ...next, meta: { ...next.meta, square: true }, props: { ...next.props, geo: 'rectangle' as const } }
	}

	override isAspectRatioLocked(shape: TLGeoShape) {
		return (shape.props.geo === 'rectangle' && shape.meta.square === true) || super.isAspectRatioLocked(shape)
	}
}
