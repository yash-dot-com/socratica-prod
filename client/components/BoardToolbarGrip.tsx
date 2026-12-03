import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { EditorAtom, useEditor, type Editor } from 'tldraw'
import { DragDropVerticalIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { isEmbeddedLesson } from '../landing/lessonRoute'
import { anchorToEdge, clampFraction, dockEdges, edgeAtPoint, isSideDock, type Placement, type Position } from './workspaceDock'

export type ToolbarOrientation = 'horizontal' | 'vertical'
export type ToolbarPosition = Position & { edge: Placement; orientation: ToolbarOrientation }
export function toolbarAt(edge: Placement, point: Position, previous: ToolbarOrientation = 'horizontal'): ToolbarPosition {
	const orientation = edge === 'floating' ? previous : isSideDock(edge) ? 'vertical' : 'horizontal'
	return { ...anchorToEdge(edge, point), edge, orientation }
}
const storageKey = 'socratica:drawing-toolbar-position'
export const toolbarOrigin = toolbarAt('bottom', { x: .5, y: 1 })
export const toolbarPosition = new EditorAtom<ToolbarPosition>('toolbar position', () => {
	if (!isEmbeddedLesson) try {
		const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
		if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y) &&
			(saved.edge === 'floating' || dockEdges.includes(saved.edge))) {
			return toolbarAt(saved.edge, { x: clampFraction(saved.x), y: clampFraction(saved.y) }, saved.orientation === 'vertical' ? 'vertical' : 'horizontal')
		}
	} catch { /* Start with the centered toolbar. */ }
	return toolbarOrigin
})

export function saveToolbarPosition(editor: Editor, position: ToolbarPosition) {
	toolbarPosition.set(editor, position)
	if (!isEmbeddedLesson) try { localStorage.setItem(storageKey, JSON.stringify(position)) } catch { /* Keep the current layout in memory. */ }
}

export function BoardToolbarGrip({ label }: { label: string }) {
	const editor = useEditor()
	const grip = useRef<HTMLButtonElement>(null)
	const drag = useRef<{ id: number; start: Position; inGrip: Position; previous: ToolbarPosition; moved: boolean } | null>(null)

	function geometry() {
		const button = grip.current
		const toolbar = button?.closest<HTMLElement>('.board-floating-toolbar')
		const board = toolbar?.offsetParent
		if (!button || !toolbar || !board) return null
		const bounds = board.getBoundingClientRect()
		const topInset = (board.querySelector('.board-control-pod[data-kind="menu"]')?.getBoundingClientRect().height ?? 36) + 16
		return { button, toolbar, bounds, topInset,
			roomX: Math.max(1, bounds.width - toolbar.offsetWidth - 16),
			roomY: Math.max(1, bounds.height - toolbar.offsetHeight - topInset - 8) }
	}

	function move(event: PointerEvent<HTMLButtonElement>) {
		const current = drag.current
		if (current?.id !== event.pointerId) return
		if (!current.moved && Math.hypot(event.clientX - current.start.x, event.clientY - current.start.y) < 4) return
		current.moved = true
		const layout = geometry()
		if (!layout) return
		const { button, toolbar, bounds, roomX, roomY, topInset } = layout
		const handle = button.getBoundingClientRect()
		const rect = toolbar.getBoundingClientRect()
		const edge = edgeAtPoint({ x: event.clientX, y: event.clientY }, bounds) ?? 'floating'
		const position = {
			x: clampFraction((event.clientX - bounds.left - 8 - (handle.left - rect.left) - current.inGrip.x) / roomX),
			y: clampFraction((event.clientY - bounds.top - topInset - (handle.top - rect.top) - current.inGrip.y) / roomY),
		}
		toolbarPosition.set(editor, toolbarAt(edge, position, toolbarPosition.get(editor).orientation))
	}

	function end(event: PointerEvent<HTMLButtonElement>) {
		const current = drag.current
		if (current?.id !== event.pointerId) return
		if (event.type === 'pointerup' && current.moved) {
			move(event)
			saveToolbarPosition(editor, toolbarPosition.get(editor))
		} else toolbarPosition.set(editor, current.previous)
		drag.current = null
	}

	function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
		const direction = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'top', ArrowDown: 'bottom' } as const
		const arrow = direction[event.key as keyof typeof direction]
		if (!arrow && event.key !== 'Home') return
		event.preventDefault()
		event.stopPropagation()
		if (event.key === 'Home') return saveToolbarPosition(editor, toolbarOrigin)
		const pos = toolbarPosition.get(editor)
		if (event.altKey) return saveToolbarPosition(editor, toolbarAt(arrow, { x: .5, y: .5 }))
		const layout = geometry()
		if (!layout) return
		const step = event.shiftKey ? 48 : 16
		const x = clampFraction(pos.x + (arrow === 'left' ? -step : arrow === 'right' ? step : 0) / layout.roomX)
		const y = clampFraction(pos.y + (arrow === 'top' ? -step : arrow === 'bottom' ? step : 0) / layout.roomY)
		// Moving along the current edge keeps the grip docked. Moving away releases it.
		let edge: Placement = (isSideDock(pos.edge) ? x === pos.x : y === pos.y) ? pos.edge : 'floating'
		if ((arrow === 'left' && x === 0) || (arrow === 'right' && x === 1) ||
			(arrow === 'top' && y === 0) || (arrow === 'bottom' && y === 1)) edge = arrow
		saveToolbarPosition(editor, toolbarAt(edge, { x, y }, pos.orientation))
	}

	return <button type="button" ref={grip} className="board-toolbar-grip" aria-label={label}
		title={label + ' · Drag to an edge to dock. Use arrow keys to move, Alt + arrows to dock, or Home to reset.'}
		onKeyDown={onKeyDown} onDoubleClick={() => saveToolbarPosition(editor, toolbarOrigin)}
		onPointerDown={event => {
			if (!event.isPrimary || event.button !== 0) return
			const rect = event.currentTarget.getBoundingClientRect()
			event.currentTarget.setPointerCapture(event.pointerId)
			drag.current = { id: event.pointerId, start: { x: event.clientX, y: event.clientY },
				inGrip: { x: event.clientX - rect.left, y: event.clientY - rect.top }, previous: toolbarPosition.get(editor), moved: false }
		}}
		onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
		<HugeiconsIcon icon={DragDropVerticalIcon} size={16} aria-hidden="true"/>
	</button>
}
