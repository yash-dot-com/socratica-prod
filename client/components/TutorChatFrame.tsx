import { useId, useImperativeHandle, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from 'react'
import { isEmbeddedLesson } from '../landing/lessonRoute'
import { BubbleChatIcon, DockIcon, DragDropVerticalIcon, Remove01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from './ui/dropdown-menu'
import { anchorToEdge, clampFraction as clamp, dockEdges, edgeAtPoint, type DockEdge, type Placement, type Position } from './workspaceDock'

const POSITION_KEY = 'socratica:floating-chat-position'
const SIZE_KEY = 'socratica:floating-chat-size'
type FrameSize = { width: number; height: number }
const defaultSize = { width: 390, height: 460 }
const defaultPosition = { x: 1, y: .91 }
function initialSize(): FrameSize {
	if (isEmbeddedLesson) return defaultSize
	try {
		const saved = JSON.parse(localStorage.getItem(SIZE_KEY) ?? 'null')
		if (Number.isFinite(saved?.width) && saved.width >= 280 && Number.isFinite(saved?.height) && saved.height >= 240) return saved
	} catch { /* Use the standard dimensions. */ }
	return defaultSize
}
const inset = 12
const resizeHandles = ['top', 'right', 'bottom', 'left', 'top-left', 'top-right', 'bottom-right', 'bottom-left'] as const
type ResizeHandle = typeof resizeHandles[number]
const compactEdges = ['top', 'bottom'] as const

function initialPosition(): Position {
	if (isEmbeddedLesson) return defaultPosition
	try {
		const saved = JSON.parse(localStorage.getItem(POSITION_KEY) ?? 'null')
		if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) return { x: clamp(saved.x), y: clamp(saved.y) }
	} catch { /* Use the default spot on the board. */ }
	return defaultPosition
}

export function TutorChatFrame({ children, title, open, onOpenChange, placement, onPlace, resetLayoutRef, compact }: {
	title?: ReactNode
	resetLayoutRef: Ref<() => void>
	children: ReactNode; open: boolean; onOpenChange(open: boolean): void
	placement: Placement; onPlace(placement: Placement): void; compact: boolean
}) {
	const contentId = useId()
	const frame = useRef<HTMLDivElement>(null)
	const drag = useRef<{ id: number; start: Position; offset: Position; previous: Position; previousPlacement: Placement; moved: boolean } | null>(null)
	const [preview, setPreview] = useState<DockEdge | null>(null)
	const suppressClick = useRef(false)
	const [position, setPosition] = useState(initialPosition)
	const [size, setSize] = useState(initialSize)
	useImperativeHandle(resetLayoutRef, () => () => {
		setPosition(defaultPosition)
		setSize(defaultSize)
		if (!isEmbeddedLesson) try {
			localStorage.removeItem(POSITION_KEY)
			localStorage.removeItem(SIZE_KEY)
		} catch { /* The in-memory defaults still apply. */ }
	}, [])
	const sizing = useRef<{ id: number; left: number; top: number; width: number; height: number; startX: number; startY: number } | null>(null)
	const { x, y } = anchorToEdge(placement, position)
	const docked = open && placement !== 'floating'
	const edges = compact ? compactEdges : dockEdges

	function travel() {
		const box = frame.current!
		const board = box.parentElement!
		return { x: Math.max(1, board.clientWidth - box.offsetWidth - 2 * inset), y: Math.max(1, board.clientHeight - box.offsetHeight - 2 * inset) }
	}
	function remember(point: Position) {
		if (isEmbeddedLesson) return
		try { localStorage.setItem(POSITION_KEY, JSON.stringify(point)) } catch { /* Keep the in-memory position. */ }
	}
	function grab(event: PointerEvent<HTMLButtonElement>) {
		suppressClick.current = false
		if (!event.isPrimary || event.button !== 0 || !frame.current) return
		const rect = frame.current.getBoundingClientRect()
		event.currentTarget.setPointerCapture(event.pointerId)
		drag.current = { id: event.pointerId, start: { x: event.clientX, y: event.clientY },
			offset: { x: (event.clientX - rect.left) / Math.max(1, rect.width), y: event.clientY - rect.top },
			previous: position, previousPlacement: placement, moved: false }
	}
	function dragTo(event: PointerEvent<HTMLButtonElement>) {
		const current = drag.current
		const box = frame.current
		const board = box?.parentElement
		if (!box || !board || current?.id !== event.pointerId) return
		if (!current.moved && Math.hypot(event.clientX - current.start.x, event.clientY - current.start.y) < 4) return
		const bounds = board.getBoundingClientRect()
		const width = open ? Math.min(size.width, bounds.width - 2 * inset) : box.offsetWidth
		const height = open ? Math.min(size.height, bounds.height - 2 * inset) : box.offsetHeight
		const next = {
			x: clamp((event.clientX - bounds.left - inset - current.offset.x * width) / Math.max(1, bounds.width - width - 2 * inset)),
			y: clamp((event.clientY - bounds.top - inset - current.offset.y) / Math.max(1, bounds.height - height - 2 * inset)),
		}
		const edge = edgeAtPoint({ x: event.clientX, y: event.clientY }, bounds, edges)
		if (!current.moved && placement !== 'floating') onPlace('floating')
		setPosition(next)
		setPreview(edge)
		current.moved = true
		return { next, edge }
	}
	function release(event: PointerEvent<HTMLButtonElement>) {
		const current = drag.current
		if (!current || current.id !== event.pointerId) return
		if (event.type === 'pointerup') {
			const drop = dragTo(event)
			if (drop) { onPlace(drop.edge ?? 'floating'); remember(drop.next) }
		} else if (current.moved) {
			onPlace(current.previousPlacement)
			setPosition(current.previous)
		}
		suppressClick.current = current.moved
		setPreview(null)
		drag.current = null
	}
	function moveWithKeys(event: KeyboardEvent<HTMLButtonElement>) {
		const dx = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
		const dy = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
		if (!(dx || dy) || docked) return
		event.preventDefault()
		event.stopPropagation()
		const range = travel()
		const step = event.shiftKey ? 48 : 16
		const next = { x: clamp(x + dx * step / range.x), y: clamp(y + dy * step / range.y) }
		onPlace('floating')
		setPosition(next)
		remember(next)
	}
	const movement = { onPointerDown: grab, onPointerMove: dragTo, onPointerUp: release, onLostPointerCapture: release, onPointerCancel: release, onKeyDown: moveWithKeys }

	function beginResize(event: PointerEvent<HTMLButtonElement>) {
		const box = frame.current
		if (!box || !event.isPrimary || event.button !== 0) return
		event.currentTarget.setPointerCapture(event.pointerId)
		sizing.current = { id: event.pointerId, left: box.offsetLeft - inset, top: box.offsetTop - inset,
			width: box.offsetWidth, height: box.offsetHeight, startX: event.clientX, startY: event.clientY }
	}
	function resizeFrom(origin: {left:number; top:number; width:number; height:number}, dx:number, dy:number, handle: ResizeHandle) {
		const board = frame.current!.parentElement!
		const width = Math.max(1, board.clientWidth - 2 * inset)
		const height = Math.max(1, board.clientHeight - 2 * inset)
		const right = origin.left + origin.width
		const bottom = origin.top + origin.height
		const next = { width: origin.width, height: origin.height }
		if (handle.includes('left')) next.width = Math.min(right, Math.max(280, origin.width - dx))
		if (handle.includes('right')) next.width = Math.min(width - origin.left, Math.max(280, origin.width + dx))
		if (handle.includes('top')) next.height = Math.min(bottom, Math.max(240, origin.height - dy))
		if (handle.includes('bottom')) next.height = Math.min(height - origin.top, Math.max(240, origin.height + dy))
		const left = handle.includes('left') ? right - next.width : origin.left
		const top = handle.includes('top') ? bottom - next.height : origin.top
		setSize(next)
		setPosition({ x: clamp(left / Math.max(1, width - next.width)), y: clamp(top / Math.max(1, height - next.height)) })
	}
	function saveSize() {
		if (isEmbeddedLesson) return
		remember(position)
		try { localStorage.setItem(SIZE_KEY, JSON.stringify(size)) } catch { /* Keep the current dimensions. */ }
	}
	return <><div ref={frame} className="app-ui tutor-chat-frame" data-open={open} data-docked={docked || undefined}
		style={{ '--chat-x': x, '--chat-y': y, '--chat-inset': `${inset}px`, '--preferred-width': `${size.width}px`, '--preferred-height': `${size.height}px` } as CSSProperties}>
		<div className="tutor-chat-bar">
			{open && <>
				{title ?? <span className="chat-fallback-title">Chat</span>}
				<button type="button" className="tutor-chat-grip" title="Drag to move. Drop at an edge to dock." aria-label="Move tutor chat" {...movement}>
					<HugeiconsIcon icon={DragDropVerticalIcon} aria-hidden="true" />
				</button>
				<DropdownMenu>
					<DropdownMenuTrigger type="button" aria-label="Chat position" title="Chat position">
						<HugeiconsIcon icon={DockIcon} aria-hidden="true"/>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						<DropdownMenuRadioGroup value={placement} onValueChange={onPlace}>
							<DropdownMenuRadioItem value="floating">Float chat</DropdownMenuRadioItem>
							{edges.map(edge => <DropdownMenuRadioItem key={edge} value={edge}>{'Dock chat ' + edge}</DropdownMenuRadioItem>)}
						</DropdownMenuRadioGroup>
					</DropdownMenuContent>
				</DropdownMenu>
			</>}
			<button type="button" className="tutor-chat-toggle" aria-expanded={open} aria-controls={contentId}
				title={open ? 'Minimize chat' : 'Open chat · drag to move'} aria-label={open ? 'Minimize chat' : 'Open chat'}
				{...(!open ? movement : {})} onClick={event => {
					if (open || !suppressClick.current || event.detail === 0) onOpenChange(!open)
					suppressClick.current = false
				}}>
				{open ? <HugeiconsIcon icon={Remove01Icon} aria-hidden="true" /> : <><HugeiconsIcon icon={BubbleChatIcon} aria-hidden="true"/><span>Chat</span></>}
			</button>
		</div>
		<div id={contentId} className="tutor-chat-body" hidden={!open}>{children}</div>
		{open && !docked && resizeHandles.map(handle => {
			return <button type="button" key={handle} className={`chat-size-grip ${handle}`}
				aria-label={`Resize chat from ${handle}; use arrow keys`} title="Drag to resize, or use arrow keys"
				onPointerDown={beginResize} onPointerMove={event => {
					const start = sizing.current
					if (start?.id === event.pointerId) resizeFrom(start, event.clientX-start.startX, event.clientY-start.startY, handle)
				}} onLostPointerCapture={() => { sizing.current = null; saveSize() }}
				onKeyDown={event => {
					const step = event.shiftKey ? 48 : 16
					const dx = event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0
					const dy = event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0
					if (!dx && !dy) return
					event.preventDefault(); event.stopPropagation()
					const box = frame.current!
					resizeFrom({left:box.offsetLeft-inset, top:box.offsetTop-inset, width:box.offsetWidth, height:box.offsetHeight}, dx, dy, handle)
				}} onKeyUp={saveSize}/>
		})}
	</div>{preview && <div className="chat-dock-preview" data-edge={preview} aria-hidden="true"/>}</>
}
