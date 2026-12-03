import { Box, createShapeId, useEditor, useValue, type Editor } from 'tldraw'
import { DEFAULT_SPHERE, LAB_WIDTH, MOTION_HEIGHT, type InteractiveShape } from '../../shared/types/InteractiveShape'

function findSphereDrawing(editor: Editor) {
	const shapes = editor.getCurrentPageShapesSorted()
	const named = shapes.find(shape => shape.type !== 'interactive' &&
		/\bsphere\b/i.test(shape.id.slice(6).replace(/[-_]/g, ' ') + ' ' + (shape.meta.note ?? '')))
	if (named) return named
	return shapes.find(shape => shape.type === 'text' && /\bsphere\b/i.test(editor.getShapeUtil(shape).getText(shape) ?? ''))
}

export function isSphereCommand(text: string, editor: Editor) {
	const request = text.trim()
	if (/^\/sphere[.!]?$/i.test(request)) return true
	if (/^(?:please )?(?:make|turn|show|open|add) .{0,70}(?:interactive|sphere slices?)[.!?]?$/i.test(request) && /\bsphere\b/i.test(request)) return true
	if (!/^(?:please )?(?:make|turn) (?:it|this|that|(?:this|that|the) (?:diagram|drawing|shape))(?: into something)? interactive[.!?]?$/i.test(request)) return false
	return !!findSphereDrawing(editor) ||
		editor.getCurrentPageShapesSorted().some(shape => shape.type === 'interactive' && shape.props.config.kind === 'sphere-slice')
}

export function openSphereSlice(editor: Editor) {
	if (editor.getIsReadonly()) return 'Open an editable board to add an interactive sphere.'
	const view = editor.getViewportPageBounds()
	const existing = editor.getCurrentPageShapesSorted().find(shape => shape.type === 'interactive' && shape.props.config.kind === 'sphere-slice')
	let bounds = existing && editor.getShapePageBounds(existing)
	if (!bounds) {
		const source = findSphereDrawing(editor)
		const original = source && editor.getShapePageBounds(source)
		bounds = new Box(original ? original.maxX + 36 : view.center.x - LAB_WIDTH/2,
			original ? original.minY : view.center.y - MOTION_HEIGHT/2, LAB_WIDTH, MOTION_HEIGHT)
		const occupied = editor.getCurrentPageShapesSorted().flatMap(shape => editor.getShapePageBounds(shape) ?? [])
		for (const b of occupied.sort((a,b) => a.minX-b.minX)) {
			if (bounds.collides(b)) bounds.x = b.maxX + 36
		}
		editor.markHistoryStoppingPoint('Add interactive sphere')
		editor.createShape<InteractiveShape>({ id: createShapeId(), type: 'interactive', x: bounds.x, y: bounds.y,
			props: { title: 'Cross-section of a sphere', config: DEFAULT_SPHERE, w: LAB_WIDTH, h: MOTION_HEIGHT } })
	}
	editor.getContainer().dispatchEvent(new Event('socratica-flat-view'))
	editor.setCurrentTool('select').selectNone()
	editor.zoomToBounds(bounds, { inset: 42, targetZoom: 1 })
	// The floating chat can cover the center of the editor on desktop.
	const screen = editor.getViewportScreenBounds()
	const chat = editor.getContainer().closest('.notebook-stage')?.querySelector('.chat-panel')?.getBoundingClientRect()
	if (chat && chat.left > screen.x + screen.w * .44 && chat.left < screen.maxX) {
		const available = chat.left - screen.x
		const z = Math.min(editor.getZoomLevel(), (available-32)/bounds.w)
		editor.setCamera({ x: available/(2*z) - bounds.center.x, y: screen.h/(2*z) - bounds.center.y, z })
	}
	return 'Drag the purple slice to change its radius and area. Drag the outside of the sphere to turn it.'
}

export function SphereSliceShortcut() {
	const editor = useEditor()
	const anchor = useValue('sphere drawing shortcut', () => {
		if (editor.getIsReadonly()) return null
		const source = findSphereDrawing(editor)
		return source ? editor.getShapePageBounds(source) : null
	}, [editor])
	if (!anchor) return null
	return <button type="button" className="sphere-slice-shortcut" style={{left: anchor.minX, top: anchor.maxY + 8}}
		onPointerDown={event => event.stopPropagation()} onClick={() => openSphereSlice(editor)}>Explore the slice ↗</button>
}
