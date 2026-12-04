import { createContext, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react'
import { TutorChatFrame } from './TutorChatFrame'
import { dockEdges, isSideDock, type Placement } from './workspaceDock'
import { isEmbeddedLesson } from '../landing/lessonRoute'

const WIDTH_KEY = 'socratica:chat-panel-width'
const HEIGHT_KEY = 'socratica:chat-panel-height'
const PLACEMENT_KEY = 'socratica:chat-placement'
const MIN_CHAT_WIDTH = 360
const MIN_CANVAS_WIDTH = 320
export const ResetChatLayoutContext = createContext<() => void>(() => {})

function savedLength(key: string) {
	if (!isEmbeddedLesson) try {
		const value = Number(localStorage.getItem(key))
		if (Number.isFinite(value) && value > 0) return value
	} catch { /* Use the default panel size. */ }
	return null
}

export function NotebookSplitLayout({ children, chat, chatTitle, open, onOpenChange }: {
	children: ReactNode; chat: ReactNode; chatTitle?: ReactNode; open: boolean; onOpenChange(open: boolean): void
}) {
	const [placement, setPlacement] = useState<Placement>(() => {
		if (isEmbeddedLesson) return 'right'
		try {
			const saved = localStorage.getItem(PLACEMENT_KEY)
			return dockEdges.find(edge => edge === saved) ?? 'floating'
		} catch { return 'floating' }
	})
	function placeChat(next: Placement) {
		setPlacement(next)
		if (!isEmbeddedLesson) try { localStorage.setItem(PLACEMENT_KEY, next) } catch { /* Apply for this session. */ }
	}

	const containerRef = useRef<HTMLDivElement>(null)
	const dragRef = useRef<{ id: number; start: number; length: number } | null>(null)
	const [available, setAvailable] = useState({ width: window.innerWidth, height: window.innerHeight })
	const [dragging, setDragging] = useState(false)
	const [preferredWidth, setWidth] = useState(() => savedLength(WIDTH_KEY))
	const [preferredHeight, setHeight] = useState(() => savedLength(HEIGHT_KEY))
	const resetFrame = useRef<() => void>(null)
	const resetLayout = useCallback(() => {
		setPlacement(isEmbeddedLesson ? 'right' : 'floating')
		setWidth(null)
		setHeight(null)
		resetFrame.current?.()
		if (!isEmbeddedLesson) try {
			for (const key of [PLACEMENT_KEY, WIDTH_KEY, HEIGHT_KEY]) localStorage.removeItem(key)
		} catch { /* The current layout has already been reset. */ }
	}, [])

	useLayoutEffect(() => {
		const container = containerRef.current
		if (!container) return
		const measure = () => setAvailable({ width: container.clientWidth, height: container.clientHeight })
		measure()
		const observer = new ResizeObserver(measure)
		observer.observe(container)
		return () => observer.disconnect()
	}, [])

	const compact = available.width <= MIN_CHAT_WIDTH + MIN_CANVAS_WIDTH
	const effectivePlacement = compact && isSideDock(placement) ? 'bottom' : placement
	const dock = open && effectivePlacement !== 'floating' ? effectivePlacement : undefined
	const vertical = isSideDock(effectivePlacement)
	const minHeight = Math.min(200, Math.floor(available.height * .5))
	const maxHeight = Math.max(minHeight, available.height - 160)
	const maxWidth = Math.max(MIN_CHAT_WIDTH, available.width - MIN_CANVAS_WIDTH)
	const width = Math.min(maxWidth, Math.max(MIN_CHAT_WIDTH, preferredWidth ?? MIN_CHAT_WIDTH))
	const height = Math.round(Math.min(maxHeight, Math.max(minHeight, preferredHeight ?? Math.min(320, available.height * .4))))
	const min = vertical ? MIN_CHAT_WIDTH : minHeight
	const max = vertical ? maxWidth : maxHeight
	const clampLength = (value: number) => Math.round(Math.max(min, Math.min(value, max)))
	const length = vertical ? width : height
	const direction = dock === 'left' || dock === 'top' ? 1 : -1
	const pointerCoordinate = (event: PointerEvent<HTMLDivElement>) => vertical ? event.clientX : event.clientY

	function resize(value: number, persist = false) {
		const next = clampLength(value)
		if (vertical) setWidth(next)
		else setHeight(next)
		if (persist && !isEmbeddedLesson) try {
			localStorage.setItem(vertical ? WIDTH_KEY : HEIGHT_KEY, String(next))
		} catch { /* The panel still resizes when storage is unavailable. */ }
	}

	function startDrag(event: PointerEvent<HTMLDivElement>) {
		if (!event.isPrimary || event.button !== 0) return
		event.preventDefault()
		event.currentTarget.focus()
		event.currentTarget.setPointerCapture(event.pointerId)
		dragRef.current = { id: event.pointerId, start: pointerCoordinate(event), length }
		setDragging(true)
	}
	function moveDrag(event: PointerEvent<HTMLDivElement>) {
		const drag = dragRef.current
		if (drag?.id === event.pointerId) resize(drag.length + direction * (pointerCoordinate(event) - drag.start))
	}
	function finishDrag(event: PointerEvent<HTMLDivElement>) {
		const drag = dragRef.current
		if (drag?.id !== event.pointerId) return
		if (event.type === 'pointerup') resize(drag.length + direction * (pointerCoordinate(event) - drag.start), true)
		else resize(drag.length)
		dragRef.current = null
		setDragging(false)
	}
	function resizeWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
		const step = (event.shiftKey ? 48 : 16) * direction
		const next = event.key === (vertical ? 'ArrowLeft' : 'ArrowUp') ? length - step
			: event.key === (vertical ? 'ArrowRight' : 'ArrowDown') ? length + step
			: event.key === 'Home' ? min : event.key === 'End' ? max : null
		if (next === null) return
		event.preventDefault()
		resize(next, true)
	}

	return <div ref={containerRef} className="tldraw-agent-container" data-chat-dock={dock} data-resizing={dragging || undefined}
		style={{ '--chat-panel-width': `${width}px`, '--chat-panel-height': `${height}px` } as CSSProperties}>
		<ResetChatLayoutContext.Provider value={resetLayout}>{children}</ResetChatLayoutContext.Provider>
		<TutorChatFrame title={chatTitle} resetLayoutRef={resetFrame} open={open} onOpenChange={onOpenChange} placement={effectivePlacement} compact={compact} onPlace={placeChat}>{chat}</TutorChatFrame>
		{dock && <div className="chat-panel-resizer" role="separator" tabIndex={0} aria-label="Resize chat panel" aria-orientation={vertical ? 'vertical' : 'horizontal'}
			aria-valuemin={min} aria-valuemax={max} aria-valuenow={length} aria-valuetext={length + ' pixels'}
			onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}
			onKeyDown={resizeWithKeyboard}>
			<span className="chat-panel-resize-knob" aria-hidden="true" />
		</div>}
	</div>
}
