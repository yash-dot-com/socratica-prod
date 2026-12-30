import { Box, createShapeId, type Editor, type TLPageId } from 'tldraw'
import { BoardReferenceSchema, type SavedBoardReference } from '../shared/types/BoardReference'
import type { AgentHelpers } from './AgentHelpers'

/** Resolve and validate model output once, before saving it to conversation history. */
export function saveBoardReferences(
	editor: Editor,
	references: unknown,
	helpers: AgentHelpers
): SavedBoardReference[] {
	if (!Array.isArray(references)) return []
	const pageId = editor.getCurrentPageId()
	const result: SavedBoardReference[] = []
	const seen = new Set<string>()
	// Cap the saved references, not the raw input: invalid, duplicate, or
	// unresolvable entries must not consume one of the 8 slots.
	for (const value of references) {
		if (result.length >= 8) break
		const parsed = BoardReferenceSchema.safeParse(value)
		if (!parsed.success) continue
		const reference = parsed.data
		let saved: SavedBoardReference
		if (reference.type === 'shapes') {
			const shapeIds = [...new Set(helpers.ensureShapeIdsExist(reference.shapeIds))]
				.map((id) => createShapeId(id))
				.filter((id) => editor.isShapeInPage(id, pageId))
			if (shapeIds.length === 0) continue
			saved = { type: 'shapes', label: reference.label, pageId, shapeIds }
		} else {
			const bounds = helpers.removeOffsetFromBox(reference.bounds)
			if (![bounds.x, bounds.y, bounds.w, bounds.h].every(Number.isFinite)) continue
			saved = { type: 'area', label: reference.label, pageId, bounds }
		}
		const key = JSON.stringify(saved)
		if (seen.has(key)) continue
		seen.add(key)
		result.push(saved)
	}
	return result
}

/** Look up live bounds so moving or resizing a drawing does not break its reference. */
export function getBoardReferenceTarget(editor: Editor, reference: SavedBoardReference) {
	if (reference.type === 'area') {
		if (!editor.getPages().some((page) => page.id === reference.pageId)) return null
		return { pageId: reference.pageId, bounds: Box.From(reference.bounds) }
	}
	const shapes = reference.shapeIds.map((id) => editor.getShape(id)).filter((shape) => !!shape)
	if (shapes.length === 0) return null
	const pageIds = shapes.map((shape) => editor.getAncestorPageId(shape))
	const pageId = pageIds.includes(reference.pageId) ? reference.pageId : pageIds[0]
	if (!pageId) return null
	const bounds = editor.getShapesPageBounds(
		shapes.filter((_, index) => pageIds[index] === pageId).map((shape) => shape.id)
	)
	return bounds ? { pageId: pageId as TLPageId, bounds } : null
}
