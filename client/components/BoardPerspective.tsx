import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { StateNode, useEditor, useQuickReactor, useValue } from 'tldraw'
import { showDepthEvent } from './boardDepthCommand'
import { BoardDepthModels } from './BoardDepthModels'
import { useBoardHinges } from './boardHinges'
import './board-perspective.css'

type Orbit = { yaw: number; tilt: number }
const initialOrbit: Orbit = { yaw: -.18, tilt: .86 }

// Keep both angles periodic across repeated revolutions.
function wrapAngle(angle: number) {
	return Math.atan2(Math.sin(angle), Math.cos(angle))
}

// Compose the board rotation ahead of tldraw's own pan and zoom transform.
// The original shape elements keep their stroke, fill, text, and stacking order.
function projectBoard(canvas: HTMLElement, { tilt, yaw }: Orbit, { width, height }: { width: number; height: number }) {
	const cx = width / 2, cy = height / 2
	const distance = 3 * Math.max(1, width, height)
	const sinX = Math.sin(tilt), cosX = Math.cos(tilt)
	const sinZ = Math.sin(yaw), cosZ = Math.cos(yaw)
	const halfX = tilt / 2, halfZ = yaw / 2
	const qx = Math.sin(halfX) * Math.cos(halfZ)
	const qy = -Math.sin(halfX) * Math.sin(halfZ)
	const qz = Math.cos(halfX) * Math.sin(halfZ)
	const qw = Math.cos(halfX) * Math.cos(halfZ)
	const style = canvas.style
	style.setProperty('--board-distance', distance + 'px')
	style.setProperty('--board-rotation', [qx, qy, qz, (2 * Math.atan2(Math.hypot(qx,qy,qz), qw)) + 'rad'].join(' '))
	style.setProperty('--paper-rotation', 'rotateX(' + tilt + 'rad) rotateZ(' + yaw + 'rad)')

	// The native camera layer pivots around the center of a 1px square.
	const dx = cx - .5, dy = cy - .5
	const ry = dx*sinZ + dy*cosZ
	style.setProperty('--board-position', `${dx - (dx*cosZ - dy*sinZ)}px ${dy - ry*cosX}px ${-ry*sinX}px`)
	canvas.dataset.tilt = String(tilt)
}

export class BoardOrbitTool extends StateNode {
	static override id = 'board-orbit'
	override onEnter() { this.editor.setCursor({ type: 'grab', rotation: 0 }) }
	override onCancel() { this.editor.setCurrentTool('select') }
}

export function BoardPerspectiveInteraction() {
	const editor = useEditor()
	const [raised, setRaised] = useState(false)
	const orbitRef = useRef<Orbit | null>(null)
	const frame = useRef<number | null>(null)
	const size = useRef({ width: 0, height: 0 })
	const activeTool = useValue('board tilt tool', () => editor.getCurrentToolId(), [editor])
	const container = editor.getContainer()
	const [canvas, setCanvas] = useState<HTMLElement | null>(null)
	useLayoutEffect(() => { setCanvas(container.querySelector<HTMLElement>('.tl-canvas')) }, [container])
	const setOrbit = useCallback((next: Orbit | null) => {
		const wasRaised = orbitRef.current !== null
		orbitRef.current = next
		// React mounts the upright artwork only when the plane opens or closes. During
		// a drag, the compositor receives the most recent angle once per display frame.
		if (wasRaised !== (next !== null)) setRaised(next !== null)
		if (!canvas || !next || !wasRaised || frame.current !== null) return
		frame.current = requestAnimationFrame(() => {
			frame.current = null
			if (orbitRef.current) projectBoard(canvas, orbitRef.current, size.current)
		})
	}, [canvas])
	useLayoutEffect(() => {
		if (!canvas) return
		const update = () => {
			size.current = { width: canvas.clientWidth, height: canvas.clientHeight }
			const current = orbitRef.current
			// A finite sheet stays well-defined even when the camera crosses the horizon.
			const { width, height } = size.current
			const radius = Math.ceil(Math.hypot(width, height))
			canvas.style.setProperty('--paper-left', (width / 2 - radius) + 'px')
			canvas.style.setProperty('--paper-top', (height / 2 - radius) + 'px')
			canvas.style.setProperty('--paper-size', (radius * 2) + 'px')
			if (current) projectBoard(canvas, current, size.current)
		}
		update()
		const observer = new ResizeObserver(update)
		observer.observe(canvas)
		return () => {
			observer.disconnect()
			if (frame.current !== null) cancelAnimationFrame(frame.current)
			frame.current = null
			delete canvas.dataset.tilt
		}
	}, [canvas])
	useBoardHinges(editor, canvas, raised)
	useQuickReactor('board depth follows camera zoom', () => {
		if (raised && canvas) canvas.style.setProperty('--board-zoom', String(editor.getZoomLevel()))
	}, [raised, canvas, editor])
	useLayoutEffect(() => {
		if (!canvas) return
		if (raised && orbitRef.current) projectBoard(canvas, orbitRef.current, size.current)
		else delete canvas.dataset.tilt
	}, [canvas, raised])
	useEffect(() => {
		const show = () => setOrbit(orbitRef.current ?? initialOrbit)
		container.addEventListener(showDepthEvent, show)
		const flatten = () => setOrbit(null)
		container.addEventListener('socratica-flat-view', flatten)
		return () => {
			container.removeEventListener(showDepthEvent, show)
			container.removeEventListener('socratica-flat-view', flatten)
		}
	}, [container, setOrbit])
	useLayoutEffect(() => {
		// Drawing and editing coordinates are the native whiteboard's coordinates.
		setOrbit(activeTool === BoardOrbitTool.id ? initialOrbit : null)
	}, [activeTool, setOrbit])
	useEffect(() => {
		if (!canvas) return
		const owner = container.ownerDocument.defaultView!
		let gesture: { id: number; x: number; y: number } | null = null
		const applyDrag = (dx: number, dy: number) => {
			const prev = orbitRef.current
			if (!prev) return
			setOrbit({
				tilt: wrapAngle(prev.tilt - dy * .008),
				yaw: wrapAngle(prev.yaw + dx * .008),
			})
		}
		const finish = (e: globalThis.PointerEvent) => {
			if (e.pointerId !== gesture?.id) return
			gesture = null
			e.stopImmediatePropagation()
			if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
		}
		const down = (e: globalThis.PointerEvent) => {
			if (!e.isPrimary) { clear(); return }
			const target = e.target as Element
			if (!canvas.contains(target) || target.closest('button,input,select,textarea,a,[contenteditable=true]')) return
			const tool = editor.getCurrentToolId()
			if (tool !== BoardOrbitTool.id) {
				// Keep the workspace's existing pan shortcuts exclusive to navigation tools.
				if (tool !== 'hand' && (e.button === 1 || (e.button === 0 && editor.inputs.getIsSpacebarPanning()))) {
					e.preventDefault()
					e.stopImmediatePropagation()
				}
				return
			}
			if (e.button !== 0 || editor.inputs.getIsSpacebarPanning()) return
			gesture = { id: e.pointerId, x: e.clientX, y: e.clientY }
			canvas.setPointerCapture(e.pointerId)
			e.preventDefault()
			e.stopImmediatePropagation()
		}
		const move = (e: globalThis.PointerEvent) => {
			if (!gesture || e.pointerId !== gesture.id) return
			if (editor.getCurrentToolId() !== BoardOrbitTool.id) { clear(); return }
			const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y
			if (e.shiftKey) {
				const camera = editor.getCamera()
				editor.setCamera({ x: camera.x + dx / camera.z, y: camera.y + dy / camera.z, z: camera.z })
			} else applyDrag(dx, dy)
			gesture.x = e.clientX
			gesture.y = e.clientY
			e.preventDefault()
			e.stopImmediatePropagation()
		}
		const clear = () => {
			if (gesture && canvas.hasPointerCapture(gesture.id)) canvas.releasePointerCapture(gesture.id)
			gesture = null
		}
		const wheel = (e: WheelEvent) => {
			const target = e.target
			if (!(target instanceof Element) || !canvas.contains(target) ||
				target.closest('input,textarea,select,[contenteditable=true],.lab-controls')) return
			const editingId = editor.getEditingShapeId()
			if (editingId && target.closest('[data-shape-id]')?.getAttribute('data-shape-id') === editingId) return

			// Chromium and WebView2 deliver touchpad pinches as Ctrl+wheel, even when
			// chat has keyboard focus. Leave unmodified navigation gestures to tldraw.
			const pinch = e.ctrlKey || e.metaKey
			const tool = editor.getCurrentToolId()
			if (!pinch && (tool === 'hand' || tool === BoardOrbitTool.id)) return
			const { isLocked, wheelBehavior, zoomSpeed } = editor.getCameraOptions()
			if (isLocked || wheelBehavior === 'none') return
			e.preventDefault()
			e.stopImmediatePropagation()
			if (!e.deltaY || (!pinch && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)))) return

			const unit = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 :
				e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? canvas.clientHeight : 1
			const invert = !pinch && editor.user.getInputMode() === 'mouse' && editor.user.getIsZoomDirectionInverted()
			const delta = Math.max(-10, Math.min(10, e.deltaY * unit)) * (invert ? 1 : -1)
			const { x, y, z } = editor.getCamera()
			const zoom = z * Math.exp(delta * zoomSpeed / 100)
			const offset = 1 / zoom - 1 / z
			const bounds = editor.getViewportScreenBounds()
			editor.setCamera({
				x: x + (e.clientX - bounds.x) * offset,
				y: y + (e.clientY - bounds.y) * offset,
				z: zoom,
			}, { immediate: true })
		}
		const key = (e: globalThis.KeyboardEvent) => {
			const target = e.target
			if (editor.getCurrentToolId() !== BoardOrbitTool.id || !e.altKey || !(target instanceof Element)) return
			const orbitButton = container.contains(target) && target.closest('[data-board-orbit-control]')
			if (!orbitButton && target !== container) {
				if (!canvas.contains(target) || target.closest('button,input,textarea,select,[contenteditable=true]')) return
			}
			const delta = ({ ArrowUp: [0,-24], ArrowDown: [0,24], ArrowLeft: [-24,0], ArrowRight: [24,0] } as Record<string, number[]>)[e.key]
			if (!delta) return
			e.preventDefault()
			e.stopImmediatePropagation()
			applyDrag(delta[0], delta[1])
		}
		container.addEventListener('pointerdown', down, true)
		container.addEventListener('wheel', wheel, { capture: true, passive: false })
		owner.addEventListener('pointermove', move, { capture: true, passive: false })
		owner.addEventListener('pointerup', finish, true)
		owner.addEventListener('pointercancel', finish, true)
		owner.addEventListener('blur', clear)
		owner.addEventListener('keydown', key, true)
		return () => {
			clear()
			container.removeEventListener('pointerdown', down, true)
			container.removeEventListener('wheel', wheel, true)
			owner.removeEventListener('pointermove', move, true)
			owner.removeEventListener('pointerup', finish, true)
			owner.removeEventListener('pointercancel', finish, true)
			owner.removeEventListener('blur', clear)
			owner.removeEventListener('keydown', key, true)
		}
	}, [canvas, container, editor, setOrbit])
	return raised ? <BoardDepthModels editor={editor} /> : null
}
