import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { LoaderCircle, Mic, MicOff, Volume2, X } from 'lucide-react'
import { Popover } from 'radix-ui'
import { Button } from './ui/button'

const POSITION_KEY = 'socratica:voice-orb-position:v1'
const SIZE = 52
const GUTTER = 16
const DIRECTIONS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
type Point = { x: number; y: number }
type Viewport = { width: number; height: number }
type Activity = 'listening' | 'hearing' | 'busy' | 'speaking' | 'muted' | 'error'

function loadPosition(): Point | null {
	try {
		const value = JSON.parse(localStorage.getItem(POSITION_KEY) ?? 'null')
		return value && Number.isFinite(value.x) && Number.isFinite(value.y)
			&& value.x >= 0 && value.x <= 1 && value.y >= 0 && value.y <= 1 ? { x: value.x, y: value.y } : null
	} catch { return null }
}

function savePosition(position: Point) {
	try { localStorage.setItem(POSITION_KEY, JSON.stringify(position)) } catch { /* Moving still works without storage. */ }
}

function getViewport(): Viewport { return { width: window.innerWidth, height: window.innerHeight } }

function travel(viewport: Viewport): Point {
	return { x: Math.max(0, viewport.width - SIZE - GUTTER * 2), y: Math.max(0, viewport.height - SIZE - GUTTER * 2) }
}

function normalize(point: Point, viewport: Viewport): Point {
	const range = travel(viewport)
	return { x: range.x ? Math.max(0, Math.min(1, (point.x - GUTTER) / range.x)) : 0,
		y: range.y ? Math.max(0, Math.min(1, (point.y - GUTTER) / range.y)) : 0 }
}

/** Presentation only: dragging and collapsing never pause the voice or lesson managers. */
export function FloatingVoiceControls({ status, activity, children }: {
	status: string
	activity: Activity
	children(collapse: () => void): ReactNode
}) {
	const [open, setOpen] = useState(false)
	const [position, setPosition] = useState(loadPosition)
	const [viewport, setViewport] = useState(getViewport)
	const [dragging, setDragging] = useState(false)
	const buttonRef = useRef<HTMLButtonElement>(null)
	const closeRef = useRef<HTMLButtonElement>(null)
	const drag = useRef<{ pointerId: number; start: Point; origin: Point; last: Point; moved: boolean } | null>(null)
	const frame = useRef<number | null>(null)
	const suppressClick = useRef(false)
	const helpId = useId()
	const range = travel(viewport)
	const point = position ? { x: GUTTER + position.x * range.x, y: GUTTER + position.y * range.y }
		: { x: GUTTER + range.x, y: Math.max(GUTTER, GUTTER + range.y - 80) }

	useEffect(() => {
		const resize = () => {
			const active = drag.current
			drag.current = null
			if (frame.current !== null) { cancelAnimationFrame(frame.current); frame.current = null }
			if (active && buttonRef.current?.hasPointerCapture(active.pointerId)) buttonRef.current.releasePointerCapture(active.pointerId)
			suppressClick.current = !!active?.moved
			setDragging(false)
			setOpen(false)
			setViewport(getViewport())
		}
		window.addEventListener('resize', resize)
		return () => {
			window.removeEventListener('resize', resize)
			if (frame.current !== null) cancelAnimationFrame(frame.current)
		}
	}, [])

	const startDrag = (event: PointerEvent<HTMLButtonElement>) => {
		if (!event.isPrimary || event.button !== 0) return
		event.stopPropagation()
		suppressClick.current = false
		event.currentTarget.setPointerCapture(event.pointerId)
		drag.current = { pointerId: event.pointerId, start: { x: event.clientX, y: event.clientY }, origin: point, last: point, moved: false }
	}
	const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
		const active = drag.current
		if (!active || active.pointerId !== event.pointerId) return
		const dx = event.clientX - active.start.x
		const dy = event.clientY - active.start.y
		if (!active.moved && Math.hypot(dx, dy) < 6) return
		if (!active.moved) { active.moved = true; setDragging(true); setOpen(false) }
		active.last = { x: active.origin.x + dx, y: active.origin.y + dy }
		if (frame.current === null) frame.current = requestAnimationFrame(() => {
			frame.current = null
			if (drag.current) setPosition(normalize(drag.current.last, viewport))
		})
	}
	const finishDrag = (event: PointerEvent<HTMLButtonElement>) => {
		const active = drag.current
		if (!active || active.pointerId !== event.pointerId) return
		drag.current = null
		if (frame.current !== null) { cancelAnimationFrame(frame.current); frame.current = null }
		setDragging(false)
		suppressClick.current = active.moved || event.type === 'pointercancel'
		if (active.moved) {
			const next = normalize(active.last, viewport)
			setPosition(next)
			savePosition(next)
		}
		if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
	}
	const moveWithKeyboard = (event: KeyboardEvent<HTMLButtonElement>) => {
		const direction = DIRECTIONS[event.key]
		if (!direction) return
		event.preventDefault()
		event.stopPropagation()
		const step = event.shiftKey ? 32 : 12
		const next = normalize({ x: point.x + direction[0] * step, y: point.y + direction[1] * step }, viewport)
		setOpen(false)
		setPosition(next)
		savePosition(next)
	}
	return createPortal(<Popover.Root open={open} onOpenChange={setOpen} modal={false}>
		<div className="app-ui voice-orb-anchor" data-dragging={dragging || undefined} data-activity={activity}
			style={{ transform: `translate3d(${point.x}px, ${point.y}px, 0)` }}>
			<Popover.Trigger asChild><Button ref={buttonRef} type="button" variant={activity === 'muted' ? 'outline' : 'default'} size="icon-lg" className="voice-orb"
				aria-label={`Hands-free: ${status}. ${open ? 'Collapse' : 'Open'} controls`} aria-describedby={helpId} title={`${status} · Click for controls, drag to move`}
				onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}
				onKeyDown={moveWithKeyboard} onClick={(event) => {
					if (suppressClick.current && event.detail !== 0) { event.preventDefault(); suppressClick.current = false }
				}}>
				{activity === 'busy' ? <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" />
					: activity === 'speaking' ? <Volume2 className="size-5" /> : activity === 'muted' ? <MicOff className="size-5" /> : <Mic className="size-5" />}
				<span className="voice-orb-badge" aria-hidden="true" />
			</Button></Popover.Trigger>
			<span id={helpId} className="sr-only">Drag to move, or use arrow keys while focused. Press Enter to open controls.</span>
			<span className="sr-only" role="status" aria-live="polite">{status}</span>
		</div>
		<Popover.Portal><Popover.Content className="app-ui voice-orb-panel" side="top" align="end" sideOffset={12} collisionPadding={16}
			aria-label="Hands-free controls" onOpenAutoFocus={(event) => { event.preventDefault(); closeRef.current?.focus() }}
			onPointerDown={(event) => event.stopPropagation()}>
			<header className="voice-orb-panel-heading"><strong>Hands-free</strong><Popover.Close asChild><Button ref={closeRef} type="button" variant="ghost" size="icon-sm" aria-label="Collapse hands-free controls" title="Collapse controls"><X /></Button></Popover.Close></header>
			{open && children(() => setOpen(false))}
		</Popover.Content></Popover.Portal>
	</Popover.Root>, document.body)
}
