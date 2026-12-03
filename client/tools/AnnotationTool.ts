import { createShapeId, DefaultColorStyle, StateNode, type Vec } from 'tldraw'
import { annotationInput, pageAnnotations, pointComment } from './annotations'

/** An annotation is a native, editable rectangle so it travels with the notebook. */
export class AnnotationTool extends StateNode {
	static override id = 'annotation'
	private origin: Vec | null = null

	override onEnter() {
		this.editor.setCursor({ type: 'cross', rotation: 0 })
	}

	override onPointerDown() {
		pointComment.set(this.editor, null)
		if (this.editor.getInstanceState().meta.annotationsHidden) {
			this.editor.updateInstanceState({ meta: { ...this.editor.getInstanceState().meta, annotationsHidden: false } })
		}
		this.origin = this.editor.inputs.getCurrentPagePoint().clone()
	}

	private bounds() {
		if (!this.origin) return null
		const end = this.editor.inputs.getCurrentPagePoint()
		return { x: Math.min(this.origin.x, end.x), y: Math.min(this.origin.y, end.y),
			w: Math.abs(this.origin.x - end.x), h: Math.abs(this.origin.y - end.y) }
	}

	override onPointerMove() {
		if (this.origin && this.editor.inputs.getIsDragging()) this.editor.updateInstanceState({ brush: this.bounds() })
	}

	override onPointerUp() {
		const box = this.bounds()
		if (!box || this.editor.getIsReadonly()) return this.onCancel()
		const dragged = (box.w ** 2 + box.h ** 2) * this.editor.getZoomLevel() ** 2 > this.editor.options.dragDistanceSquared
		this.origin = null
		this.editor.updateInstanceState({ brush: null })
		if (!dragged) {
			const hit = this.editor.getShapeAtPoint(this.editor.inputs.getCurrentPagePoint(), {
				hitInside: true, filter: shape => shape.meta.annotation === true,
			})
			if (hit) {
				annotationInput.set(this.editor, null)
				this.editor.select(hit.id)
				this.editor.getContainer().focus({ preventScroll: true })
				return
			}
			this.editor.selectNone()
			pointComment.set(this.editor, { id: createShapeId(), x: box.x, y: box.y,
				pageId: this.editor.getCurrentPageId(), isNew: true })
			return
		}
		const scale = this.editor.getResizeScaleFactor()
		const id = createShapeId()
		this.editor.markHistoryStoppingPoint('place annotation')
		this.editor.createShape({ id, type: 'geo', x: box.x, y: box.y,
			meta: { annotation: true, annotationNumber: 1 + Math.max(0, ...pageAnnotations(this.editor).map(item => item.number)) },
			props: { geo: 'rectangle', w: dragged ? Math.max(box.w, 64 * scale) : 220 * scale,
				h: dragged ? Math.max(box.h, 40 * scale) : 84 * scale, scale,
				dash: 'dashed', fill: 'none', font: 'sans', align: 'start', verticalAlign: 'start',
				color: this.editor.getStyleForNextShape(DefaultColorStyle) },
		})
		annotationInput.set(this.editor, { id, focusInput: true })
		if (!this.editor.getInstanceState().isToolLocked) this.editor.setCurrentTool('select')
		this.editor.select(id)
	}

	override onCancel() { this.editor.setCurrentTool('select') }
	override onInterrupt() { this.onCancel() }
	override onExit() {
		pointComment.set(this.editor, null)
		this.origin = null
		this.editor.updateInstanceState({ brush: null })
		this.editor.setCursor({ type: 'default', rotation: 0 })
	}
}
