import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { DefaultMenuPanel, EditorAtom, useEditor, useValue, type Editor } from 'tldraw'
import { GripVertical, Moon, Sun } from 'lucide-react'
import { saveAppearance } from '../appearance'
import { isEmbeddedLesson } from '../landing/lessonRoute'
import { anchorToEdge, clampFraction, edgeAtPoint, type Position } from './workspaceDock'

type Kind = 'menu' | 'zoom'
const defaults = { menu: { x: 0, y: 0 }, zoom: { x: 1, y: 0 } }
const key = (kind: Kind) => 'socratica:board-controls:' + kind

function initial(kind: Kind): Position {
	if (!isEmbeddedLesson) try {
		const saved = JSON.parse(localStorage.getItem(key(kind)) ?? 'null')
		if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) return { x: clampFraction(saved.x), y: clampFraction(saved.y) }
	} catch { /* Use the default corner. */ }
	return defaults[kind]
}
const positions = {
	menu: new EditorAtom<Position>('board menu position', () => initial('menu')),
	zoom: new EditorAtom<Position>('board zoom position', () => initial('zoom')),
}
function save(editor: Editor, kind: Kind, pos: Position) {
	positions[kind].set(editor, pos)
	if (!isEmbeddedLesson) try { localStorage.setItem(key(kind), JSON.stringify(pos)) } catch { /* Keep the session layout. */ }
}
export function resetControlPositions(editor: Editor) {
	save(editor, 'menu', defaults.menu)
	save(editor, 'zoom', defaults.zoom)
}

export function BoardControlPod({kind, children}: {kind: Kind; children: ReactNode}) {
	const editor = useEditor()
	const pos = useValue('board control placement', () => positions[kind].get(editor), [editor, kind])
	const element = useRef<HTMLDivElement>(null)
	const detach = useRef<(() => void) | null>(null)
	useEffect(() => () => detach.current?.(), [])
	const drag = useRef<{id: number; dx: number; dy: number; before: Position} | null>(null)
	function geometry() {
		const bounds = element.current?.offsetParent?.getBoundingClientRect()
		const rect = element.current?.getBoundingClientRect()
		return bounds && rect ? { bounds, rect, width: Math.max(1, bounds.width - rect.width - 16), height: Math.max(1, bounds.height - rect.height - 16) } : null
	}
	function move(event: PointerEvent) {
		const d = drag.current, g = geometry()
		if (!d || !g || d.id !== event.pointerId) return
		event.stopImmediatePropagation()
		const point = { x: clampFraction((event.clientX - g.bounds.left - 8 - d.dx) / g.width), y: clampFraction((event.clientY - g.bounds.top - 8 - d.dy) / g.height) }
		const edge = edgeAtPoint({x:event.clientX, y:event.clientY}, g.bounds)
		positions[kind].set(editor, edge ? anchorToEdge(edge, point) : point)
	}
	function end(event: PointerEvent) {
		const d = drag.current
		if (!d || d.id !== event.pointerId) return
		event.stopImmediatePropagation()
		if (event.type === 'pointerup') save(editor, kind, positions[kind].get(editor))
		else positions[kind].set(editor, d.before)
		drag.current = null
		detach.current?.()
	}
	const label = kind === 'menu' ? 'Move board controls' : 'Move zoom controls'
	return <div ref={element} className="board-control-pod" data-kind={kind} data-home={pos.x===defaults[kind].x && pos.y===0}
		style={{'--pod-x':pos.x,'--pod-y':pos.y} as CSSProperties}>
		<button type="button" className="pod-grip" aria-label={label} title={label + ' · Drag or use arrow keys. Home restores the default corner.'}
			onPointerDownCapture={e => {
				if (!e.isPrimary || e.button !== 0 || !element.current) return
				e.preventDefault()
				e.stopPropagation()
				const rect = element.current.getBoundingClientRect()
				const owner = e.currentTarget.ownerDocument.defaultView!
				detach.current?.()
				e.currentTarget.setPointerCapture(e.pointerId)
				drag.current = {id:e.pointerId, dx:e.clientX-rect.left, dy:e.clientY-rect.top, before:pos}
				const cancel = () => {
					if (drag.current) positions[kind].set(editor, drag.current.before)
					drag.current = null
					detach.current?.()
				}
				owner.addEventListener('pointermove', move, true)
				owner.addEventListener('pointerup', end, true)
				owner.addEventListener('pointercancel', end, true)
				owner.addEventListener('blur', cancel)
				detach.current = () => {
					owner.removeEventListener('pointermove', move, true)
					owner.removeEventListener('pointerup', end, true)
					owner.removeEventListener('pointercancel', end, true)
					owner.removeEventListener('blur', cancel)
					detach.current = null
				}
			}}
			onDoubleClick={() => save(editor, kind, defaults[kind])} onKeyDown={e => {
				const g = geometry()
				if (!g || !['Home','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) return
				e.preventDefault(); e.stopPropagation()
				const step = e.shiftKey ? 48 : 16
				save(editor, kind, e.key === 'Home' ? defaults[kind] : {
					x: clampFraction(pos.x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0) / g.width),
					y: clampFraction(pos.y + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0) / g.height),
				})
			}}><GripVertical size={16} aria-hidden="true"/></button>
		{children}
	</div>
}

export function BoardMenuPanel() {
	const editor = useEditor()
	const dark = useValue('pinned board theme', () => editor.getColorMode() === 'dark', [editor])
	const Icon = dark ? Moon : Sun
	return <BoardControlPod kind="menu"><DefaultMenuPanel/>
		<button type="button" className="pod-theme" title="Toggle dark mode" aria-label="Dark mode" aria-pressed={dark}
			onClick={() => saveAppearance(dark ? 'light' : 'dark')}><Icon size={16} aria-hidden="true"/></button>
	</BoardControlPod>
}
