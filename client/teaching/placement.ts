import { Box, type Editor, type TLShapeId, type VecModel } from 'tldraw'

import type { TeachingPlan } from '../../shared/types/Teaching'

/** Reserve a clear horizontal lane for an independent diagram while keeping its parts together. */
export function lessonOffset(editor: Editor, plan: TeachingPlan, offset: VecModel) {
	const operations = plan.steps.flatMap(step => step.operations)
	const shapes = operations.flatMap(op => op.type === 'draw' ? op.shapes : [])
	const ids = new Set(shapes.map(shape => shape.shapeId))
	if (!shapes.length || shapes.some(shape => (shape._type === 'arrow' || shape._type === 'line') &&
		((shape.fromId && !ids.has(shape.fromId)) || (shape.toId && !ids.has(shape.toId))))) return offset
	for (const op of operations) {
		if (op.type === 'highlight' && (op.target.type === 'area' || op.target.shapeIds.some(id => !ids.has(id)))) return offset
		if ((op.type === 'hide' || op.type === 'reveal') && op.shapeIds.some(id => !ids.has(id))) return offset
	}
	const boxes = shapes.flatMap(shape => {
		if (shape._type === 'pen') return [Box.FromPoints(shape.points)]
		if ('x1' in shape) return [Box.FromPoints([{ x: shape.x1, y: shape.y1 }, { x: shape.x2, y: shape.y2 }])]
		if (!('x' in shape)) return []
		return [new Box(shape.x, shape.y, 'w' in shape ? shape.w : 1, 'h' in shape ? shape.h : 1)]
	})
	if (!boxes.length) return offset
	const scene = Box.Common(boxes).expandBy(32)
	scene.x -= offset.x
	scene.y -= offset.y
	const occupied = editor.getCurrentPageShapes().flatMap(shape => {
		const box = shape.opacity && editor.getShapeMaskedPageBounds(shape)
		return box ? [box] : []
	})
	const startX = scene.x
	for (const box of occupied.sort((a, b) => a.x - b.x)) {
		if (scene.collides(box)) scene.x = box.maxX + 32
	}
	return { ...offset, x: offset.x - (scene.x - startX) }
}

/** Move a caption or equation row as a unit, keeping its horizontal alignment. */
export function clearLessonText(editor: Editor, ids: TLShapeId[], obstacles: Box[]) {
	const bounds = editor.getShapesPageBounds(ids)?.clone()
	if (!bounds) return 0
	const top = bounds.y
	for (const obstacle of obstacles.sort((a, b) => a.y - b.y)) {
		if (bounds.minX >= obstacle.maxX || bounds.maxX <= obstacle.minX) continue
		if (bounds.minY < obstacle.maxY + 8 && bounds.maxY + 8 > obstacle.minY) {
			bounds.y = obstacle.maxY + 12
		}
	}
	const dy = bounds.y - top
	if (dy) editor.updateShapes(ids.map(id => {
		const shape = editor.getShape(id)!
		return { id, type: shape.type, y: shape.y + dy }
	}))
	return dy
}

/** Empty containers can enclose labels intentionally. Labeled objects reserve space. */
export function visibleLabelBounds(editor: Editor, excluded: Set<TLShapeId>) {
	return editor.getCurrentPageShapes().flatMap(shape => {
		if (excluded.has(shape.id) || !shape.opacity || !editor.getShapeUtil(shape).getText(shape)?.trim()) return []
		const bounds = editor.getShapeMaskedPageBounds(shape)
		return bounds ? [bounds] : []
	})
}
