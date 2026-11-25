import { CSSProperties, KeyboardEvent, PointerEvent, ReactNode, useLayoutEffect, useRef, useState } from 'react'

const WIDTH_KEY = 'socratica:chat-panel-width'
const MIN_CHAT_WIDTH = 280
const MIN_CANVAS_WIDTH = 320

export function NotebookSplitLayout({ children, collapsed = false }: { children: ReactNode; collapsed?: boolean }) {
	const containerRef = useRef<HTMLDivElement>(null)
	const dragRef = useRef<{ pointerId: number; x: number; width: number } | null>(null)
	const [availableWidth, setAvailableWidth] = useState(0)
	const [dragging, setDragging] = useState(false)
	const [preferredWidth, setPreferredWidth] = useState<number | null>(() => {
		try {
			const saved = localStorage.getItem(WIDTH_KEY)
			const width = saved === null ? NaN : Number(saved)
			return Number.isFinite(width) && width >= MIN_CHAT_WIDTH ? width : null
		} catch { return null }
	})
	const maxWidth = Math.max(MIN_CHAT_WIDTH, availableWidth - MIN_CANVAS_WIDTH)
	const clampWidth = (value: number) => Math.round(Math.max(MIN_CHAT_WIDTH, Math.min(value, maxWidth)))
	const width = clampWidth(preferredWidth ?? Math.min(360, availableWidth * 0.34))

	useLayoutEffect(() => {
		const container = containerRef.current
		if (!container) return
		const measure = () => setAvailableWidth(container.getBoundingClientRect().width)
		measure()
		const observer = new ResizeObserver(measure)
		observer.observe(container)
		return () => observer.disconnect()
	}, [])

	const rememberWidth = (value: number) => {
		try { localStorage.setItem(WIDTH_KEY, String(value)) } catch { /* Resizing still works if storage is unavailable. */ }
	}
	const startDrag = (event: PointerEvent<HTMLDivElement>) => {
		if (!event.isPrimary || event.button !== 0) return
		event.preventDefault()
		event.currentTarget.focus()
		event.currentTarget.setPointerCapture(event.pointerId)
		dragRef.current = { pointerId: event.pointerId, x: event.clientX, width }
		setDragging(true)
	}
	const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
		const drag = dragRef.current
		if (!drag || drag.pointerId !== event.pointerId) return
		setPreferredWidth(clampWidth(drag.width + drag.x - event.clientX))
	}
	const finishDrag = (event: PointerEvent<HTMLDivElement>) => {
		const drag = dragRef.current
		if (!drag || drag.pointerId !== event.pointerId) return
		const finalWidth = event.type === 'pointerup'
			? clampWidth(drag.width + drag.x - event.clientX)
			: width
		setPreferredWidth(finalWidth)
		rememberWidth(finalWidth)
		dragRef.current = null
		setDragging(false)
		if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
	}
	const resizeWithKeyboard = (event: KeyboardEvent<HTMLDivElement>) => {
		const step = event.shiftKey ? 40 : 10
		const next = event.key === 'ArrowLeft' ? width + step : event.key === 'ArrowRight' ? width - step
			: event.key === 'Home' ? MIN_CHAT_WIDTH : event.key === 'End' ? maxWidth : null
		if (next === null) return
		event.preventDefault()
		const value = clampWidth(next)
		setPreferredWidth(value)
		rememberWidth(value)
	}

	return <div ref={containerRef} className="tldraw-agent-container" data-chat-collapsed={collapsed || undefined} data-resizing={dragging || undefined}
		style={{ '--chat-panel-width': `${width}px` } as CSSProperties}>
		{children}
		<div className="chat-panel-resizer" role="separator" tabIndex={0} aria-label="Resize chat panel" aria-orientation="vertical"
			aria-valuemin={MIN_CHAT_WIDTH} aria-valuemax={maxWidth} aria-valuenow={width} aria-valuetext={`${width} pixels`}
			onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}
			onKeyDown={resizeWithKeyboard}>
			<span className="chat-panel-resize-knob" aria-hidden="true" />
		</div>
	</div>
}
