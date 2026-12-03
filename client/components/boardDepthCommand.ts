import { createShapeId, type Editor, type TLShapeId } from 'tldraw'
import type { ContextItem } from '../../shared/types/ContextItem'

export const showDepthEvent = 'socratica-show-model'
const modelTypes = new Set(['geo', 'draw', 'highlight', 'line', 'arrow', 'image'])
type DepthMode = 'model' | 'flat'
const imageNoun = /\b(?:images?|photos?|photographs?|pictures?|rasters?|screenshots?)\b/

function normalize(input: string) {
	return input.normalize('NFKC').toLowerCase()
		.replace(/’/g, "'")
		.replace(/\b(two|three|2|3)[\s-]*(?:dimensional|dimensions?|d)\b/g,
			(_, size: string) => size === 'three' || size === '3' ? '3d' : '2d')
		.replace(/[.,!?]+/g, ' ').replace(/\s+/g, ' ').trim()
}

export function depthCommand(input: string): DepthMode | undefined {
	const text = normalize(input)
	if (/^\/[23]d$/.test(text)) return text === '/3d' ? 'model' : 'flat'
	if (/\b(?:not|don't|never|explain|how to|how do|what is|why|instead of|without)\b/.test(text)) return
	const hasImage = imageNoun.test(text)
	const hasTarget = hasImage || /\b(?:this|that|these|those|it|them|selected|drawings?|diagram|selection|shapes?|board|canvas)\b/.test(text)
	const directive = /^(?:(?:hey|please|now|just) |(?:can|could|would|will) you |(?:i want|i need|i'd like)(?: you)?(?: to)? )*(?:turn|make|convert|render|transform|change|show|extrude|flatten|give|add|visuali[sz]e|reconstruct|create|build|generate|3d-?ify)\b/
	const passive = /^(?:i(?:'d like| want| need) |please )?.*\b(?:to be|should be|can be) (?:turned|converted|made|rendered|transformed)\b/
	const shorthand = /^(?:(?:this|these|the|my|selected) )?(?:images?|photos?|pictures?) (?:in|to|into|as) [23]d\b/
	if (!directive.test(text) && !passive.test(text) && !shorthand.test(text)) return
	if (/\b(?:generate|create|build|make) (?:me )?(?:a |an |new |a new )/.test(text) && !/\b(?:from|of|using|with|out of) (?:this|that|the|these|those|my|the selected)\b/.test(text)) return
	if (/\bflatten\b/.test(text) && (hasTarget || text === 'flatten')) return 'flat'
	if (!hasTarget) return
	if (/\b(?:extrude|3d-?ify)\b|\b(?:give|add)\b.*\bdepth\b/.test(text)) return 'model'
	const dimensions = [...text.matchAll(/\b([23])d\b/g)]
	if (!dimensions.length) return
	const destination = text.match(/\b(?:to|into|in|as) (?:a |an )?([23])d\b/)
	const fromSource = text.match(/\b([23])d\b.*\b(?:from|using|out of)\b/)
	return (destination?.[1] ?? fromSource?.[1] ?? dimensions.at(-1)?.[1]) === '3' ? 'model' : 'flat'
}

export function depthContextIds(context: ContextItem[] = []): TLShapeId[] {
	return context.filter(item => item.source === 'user').flatMap(item => item.type === 'shape' ? [item.shape] : item.type === 'shapes' ? item.shapes : [])
		.map(shape => createShapeId(shape.shapeId.replace(/^shape:/, '')))
}

export function applyDepthCommand(editor: Editor, mode: DepthMode, input: string, contextIds: TLShapeId[] = []) {
	if (editor.getIsReadonly()) return 'Open an editable board to change this drawing.'
	const text = normalize(input)
	const selected = contextIds.length ? contextIds : editor.getSelectedShapeIds()
	const allImages = /\b(?:all|both|every) (?:the |my )?(?:images?|photos?|pictures?|screenshots?|photographs?)\b/.test(text)
	const ids = selected.length && !allImages ? editor.getShapeAndDescendantIds(selected) : null
	const candidates = ids ? [...ids].flatMap(id => editor.getShape(id) ?? []) : editor.getCurrentPageShapesSorted()
	const wantsImage = imageNoun.test(text)
	const editable = candidates.filter(shape => modelTypes.has(shape.type) && editor.getAncestorPageId(shape) === editor.getCurrentPageId() &&
		!editor.isShapeHidden(shape.id) && !editor.isShapeOrAncestorLocked(shape) && !shape.meta.annotation &&
		(mode === 'model' || !!ids || shape.meta.modelDepth === true))
	const images = editable.filter(shape => shape.type === 'image')
	// Learners also call a selected sketch or a group on their board a picture.
	const shapes = wantsImage && (images.length || !ids) ? images : editable
	if (!shapes.length) return wantsImage ? 'Upload a photo or select the drawing you want to turn into 3D.' :
		'Select a drawing or an image on the board, then send ' + (mode === 'model' ? '/3d.' : '/2d.')
	const whole = /\b(?:whole|entire) (?:diagram|board|drawing|selection)\b/.test(text)
	const pluralImages = /\b(?:images|photos|pictures|screenshots|photographs)\b/.test(text)
	if (!ids && shapes.length > 1 && !whole && !pluralImages && !(mode === 'flat' && text === '/2d')) {
		return wantsImage ? 'Which image? Select it on the board, or say “convert all images to 3D”.' :
			'Select the parts you want to change, or ask to change the whole diagram.'
	}
	const enabled = mode === 'model'
	const changes = shapes.filter(shape => (shape.meta.modelDepth === true) !== enabled)
	if (changes.length) {
		editor.markHistoryStoppingPoint('Change drawing depth')
		editor.updateShapes(changes.map(shape => ({ id: shape.id, type: shape.type, meta: { ...shape.meta, modelDepth: enabled } })))
	}
	if (enabled) {
		editor.setCurrentTool('board-orbit')
		const bounds = editor.getShapePageBounds(shapes[0])?.clone()
		for (const shape of shapes.slice(1)) {
			const other = editor.getShapePageBounds(shape)
			if (bounds && other) bounds.union(other)
		}
		if (bounds && !editor.getViewportPageBounds().containsPoint(bounds.center)) editor.zoomToBounds(bounds, { inset: 64, targetZoom: 1 })
		editor.getContainer().dispatchEvent(new CustomEvent(showDepthEvent, {
			detail: bounds ? { x: bounds.center.x, y: bounds.maxY } : undefined,
		}))
	}
	if (!enabled) {
		if (editor.getCurrentToolId() === 'board-orbit') editor.setCurrentTool('select')
		return 'Your drawing is flat again.'
	}
	return shapes.some(shape => shape.type === 'image')
		? 'Opened the 3D view for your image. Drag to rotate the surface. Send /2d to flatten it.'
		: 'Your drawing now has depth. Drag up or sideways to explore it. Type /2d to flatten it.'
}
