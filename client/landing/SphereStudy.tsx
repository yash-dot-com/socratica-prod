import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import './sphere-study.css'

type Point = [number, number]
type Point3D = [number, number, number]

const ink = '#244cd0'
const turn = 2 * Math.PI
const tilt = -0.13
const initialView = { azimuth: 0.57, elevation: 0.35 }

function drawSphere(canvas: HTMLCanvasElement, heightFraction: number, { azimuth, elevation }: typeof initialView) {
	const width = canvas.clientWidth
	const height = canvas.clientHeight
	if (!width || !height) return
	const density = Math.min(window.devicePixelRatio || 1, 3)
	const bitmapWidth = Math.round(width * density)
	const bitmapHeight = Math.round(height * density)
	if (canvas.width !== bitmapWidth || canvas.height !== bitmapHeight) {
		canvas.width = bitmapWidth
		canvas.height = bitmapHeight
	}
	const ctx = canvas.getContext('2d')
	if (!ctx) return
	ctx.setTransform(bitmapWidth / width, 0, 0, bitmapHeight / height, 0, 0)
	ctx.clearRect(0, 0, width, height)
	ctx.lineJoin = 'round'
	ctx.lineCap = 'round'

	const radius = Math.min(width / 3.25, height / 2.5)
	const cx = width * 0.5
	const cy = height * 0.53
	const cosAz = Math.cos(azimuth), sinAz = Math.sin(azimuth)
	const cosEl = Math.cos(elevation), sinEl = Math.sin(elevation)
	const cosTilt = Math.cos(tilt), sinTilt = Math.sin(tilt)

	function project([x, y, z]: Point3D): Point3D {
		const right = x * cosAz - y * sinAz
		const forward = x * sinAz + y * cosAz
		const down = forward * sinEl - z * cosEl
		return [
			cx + radius * (right * cosTilt - down * sinTilt),
			cy + radius * (right * sinTilt + down * cosTilt),
			forward * cosEl + z * sinEl,
		]
	}
	const point = (x: number, y: number, z: number): Point => {
		const [px, py] = project([x, y, z])
		return [px, py]
	}
	const label = (value: string, position: Point, dx: number, dy: number, color = ink) => {
		ctx.font = 'italic 15px Georgia, serif'
		ctx.strokeStyle = 'rgba(246, 248, 241, .9)'
		ctx.lineWidth = 3
		ctx.strokeText(value, position[0] + dx, position[1] + dy)
		ctx.fillStyle = color
		ctx.fillText(value, position[0] + dx, position[1] + dy)
	}
	const stroke = (points: Point[], color: string, thickness: number, dash: number[] = []) => {
		ctx.beginPath()
		points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
		ctx.strokeStyle = color
		ctx.lineWidth = thickness
		ctx.setLineDash(dash)
		ctx.stroke()
		ctx.setLineDash([])
	}

	// Project the construction axes and the slice plane in the same coordinate system.
	const axes: [Point3D, Point3D, string][] = [
		[[-1.55, 0, 0], [1.55, 0, 0], 'x'],
		[[0, -1.65, 0], [0, 1.65, 0], 'y'],
		[[0, 0, -1.15], [0, 0, 1.23], 'z'],
	]
	for (const [from, to, name] of axes) {
		const start = point(...from), end = point(...to)
		stroke([start, end], '#9aaac3', 0.8, [3, 4])
		label(name, end, name === 'y' ? -9 : 4, name === 'z' ? 1 : 5, '#64758c')
	}

	const surface = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius)
	surface.addColorStop(0, 'rgba(255, 255, 255, .52)')
	surface.addColorStop(1, 'rgba(156, 186, 248, .22)')
	ctx.beginPath()
	ctx.arc(cx, cy, radius, 0, turn)
	ctx.fillStyle = surface
	ctx.fill()

	const back = new Path2D()
	const front = new Path2D()
	function addWire(curve: (t: number) => Point3D, segments: number) {
		let previous = project(curve(0))
		for (let i = 1; i <= segments; i++) {
			const next = project(curve(i / segments))
			const path = previous[2] + next[2] > 0 ? front : back
			path.moveTo(previous[0], previous[1])
			path.lineTo(next[0], next[1])
			previous = next
		}
	}
	for (let i = 1; i < 14; i++) {
		const latitude = i * Math.PI / 14
		const ring = Math.sin(latitude)
		addWire(t => [ring * Math.cos(t * turn), ring * Math.sin(t * turn), Math.cos(latitude)], 96)
	}
	for (let i = 0; i < 20; i++) {
		const longitude = i * turn / 20
		addWire(t => [
			Math.sin(t * Math.PI) * Math.cos(longitude),
			Math.sin(t * Math.PI) * Math.sin(longitude),
			Math.cos(t * Math.PI),
		], 48)
	}
	ctx.strokeStyle = 'rgba(62, 95, 193, .28)'
	ctx.lineWidth = 0.75
	ctx.stroke(back)

	const h = heightFraction
	const sectionRadius = Math.sqrt(1 - h * h)
	const halfSide = sectionRadius * 1.16
	const corners = [
		point(-halfSide, -halfSide, h), point(halfSide, -halfSide, h),
		point(halfSide, halfSide, h), point(-halfSide, halfSide, h),
	]
	ctx.beginPath()
	ctx.moveTo(...corners[0])
	for (const corner of corners.slice(1)) ctx.lineTo(...corner)
	ctx.closePath()
	ctx.fillStyle = 'rgba(116, 153, 246, .18)'
	ctx.fill()
	ctx.strokeStyle = '#7a95de'
	ctx.lineWidth = 0.8
	ctx.stroke()

	const center = point(0, 0, h)
	const disk = new Path2D()
	disk.ellipse(...center, radius * sectionRadius, radius * sectionRadius * sinEl, tilt, 0, turn)
	ctx.fillStyle = 'rgba(120, 157, 248, .51)'
	ctx.fill(disk)
	ctx.lineWidth = 1
	ctx.strokeStyle = '#3c62cc'
	ctx.stroke(front)
	ctx.strokeStyle = ink
	ctx.lineWidth = 1.8
	ctx.stroke(disk)
	ctx.beginPath()
	ctx.arc(cx, cy, radius, 0, turn)
	ctx.lineWidth = 1.45
	ctx.stroke()

	// A radius in the silhouette plane projects to its full length.
	const radiusEnd: Point = [cx + radius * 0.77, cy + radius * Math.sqrt(1 - 0.77 ** 2)]
	stroke([[cx, cy], radiusEnd], '#203e9e', 1.35)
	label('r', [cx + (radiusEnd[0] - cx) * 0.75, cy + (radiusEnd[1] - cy) * 0.75], -4, -5)
	stroke([[cx, cy], center], ink, 1.6, [3, 2])
	if (Math.abs(h) >= 0.1) label('h', [(cx + center[0]) / 2, (cy + center[1]) / 2], -13, 5)
	for (const [x, y] of [[cx, cy], center]) {
		ctx.beginPath()
		ctx.arc(x, y, 2.5, 0, turn)
		ctx.fillStyle = ink
		ctx.fill()
	}
}

export default function SphereStudy() {
	const [sliceHeight, setSliceHeight] = useState(30)
	const [view, setView] = useState(initialView)
	const drag = useRef<{ id: number, x: number, y: number } | null>(null)
	const canvasRef = useRef<HTMLCanvasElement>(null)
	const sliderId = useId()
	const heightFraction = sliceHeight / 100
	const displayHeight = heightFraction.toFixed(2).replace('-', '−')
	const redraw = useEffectEvent(() => {
		if (canvasRef.current) drawSphere(canvasRef.current, heightFraction, view)
	})
	function rotate(dx: number, dy: number) {
		setView(previous => ({
			azimuth: previous.azimuth + dx * .012,
			elevation: Math.max(.06, Math.min(1.38, previous.elevation + dy * .009)),
		}))
	}

	useEffect(() => {
		const canvas = canvasRef.current
		if (!canvas) return
		const observer = new ResizeObserver(redraw)
		observer.observe(canvas)
		return () => observer.disconnect()
	}, [])
	useEffect(() => { redraw() }, [heightFraction, view])

	return <figure className="sphere-study" aria-label="Interactive cross section of a sphere">
		<figcaption className="sphere-study-heading">Drag to turn</figcaption>
		<canvas ref={canvasRef} className="sphere-study-plot" role="img" tabIndex={0}
			aria-label="A sphere with a blue slice. Drag or use the arrow keys to turn it."
			onPointerDown={event => {
				if (event.button !== 0 || drag.current) return
				event.currentTarget.setPointerCapture(event.pointerId)
				drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
			}}
			onPointerMove={event => {
				if (drag.current?.id !== event.pointerId) return
				rotate(event.clientX - drag.current.x, event.clientY - drag.current.y)
				drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
			}}
			onLostPointerCapture={() => { drag.current = null }}
			onKeyDown={event => {
				const turns: Record<string, Point> = { ArrowLeft: [-14,0], ArrowRight: [14,0], ArrowUp: [0,14], ArrowDown: [0,-14] }
				const step = turns[event.key]
				if (step) { event.preventDefault(); rotate(...step) }
			}}/>
		<div className="sphere-study-controls">
			<label htmlFor={sliderId}>Move the slice</label>
			<input id={sliderId} type="range" min="-95" max="95" step="1" value={sliceHeight}
				aria-valuetext={`${heightFraction.toFixed(2)} times the sphere radius`}
				onChange={event => setSliceHeight(event.currentTarget.valueAsNumber)}/>
			<output htmlFor={sliderId}>{displayHeight} <i>r</i></output>
		</div>
	</figure>
}
