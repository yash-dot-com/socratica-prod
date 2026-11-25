import { Pause, Play, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { useEffect, useId, useRef, useState, type PointerEvent } from 'react'
import type { MotionConfig } from '../../shared/types/InteractiveShape'
import { LabRange } from './LabRange'
import { motionAt, motionDuration } from './motionMath'

const W = 468, H = 224
const ground = 199

export function MotionDiagram({ config, time = 0, onSeek }: { config: MotionConfig; time?: number; onSeek?(time: number): void }) {
	const { x, y, t, speed } = motionAt(config, time)
	const duration = motionDuration(config)
	let project: (x: number, y: number) => [number, number]
	let scene
	if (config.kind === 'pendulum') {
		const scale = 145 / config.length
		const start = motionAt(config, 0)
		const pivotX = W / 2, pivotY = 27
		const bobX = pivotX + x * scale, bobY = pivotY - y * scale
		project = (x, y) => [pivotX + x * scale, pivotY - y * scale]
		scene = <>
			<path d={`M${pivotX + start.x * scale} ${pivotY - start.y * scale} A145 145 0 0 1 ${pivotX - start.x * scale} ${pivotY - start.y * scale}`} fill="none" stroke="#718bc5" strokeWidth={2.2} strokeDasharray="3 7" strokeLinecap="round" />
			<path d={`M${pivotX} ${pivotY}V${pivotY + 153}`} stroke="#96949d" strokeDasharray="4 5" />
			<path d={`M${pivotX - 34} ${pivotY + 2}q32 -3 68 -2 M${pivotX - 24} ${pivotY + 1}l6 -8m5 7 6 -8m6 7 6 -8m6 7 6 -8`} stroke="#625f70" fill="none" strokeWidth={2} strokeLinecap="round" />
			<path d={`M${pivotX} ${pivotY} L${bobX} ${bobY}`} stroke="#2e4f9b" strokeWidth={2.8} strokeLinecap="round" />
			<text x={pivotX + 47} y={pivotY + 6}>Pivot</text>
		</>
	} else {
		const range = motionAt(config, duration).x
		const peak = config.kind === 'free-fall' ? config.height : motionAt(config, duration / 2).y
		const scale = Math.min((W - 95) / Math.max(range, .1), 156 / Math.max(peak, .1))
		const origin = config.kind === 'free-fall' ? W / 2 : (W - range * scale) / 2
		project = (x, y) => [origin + x * scale, ground - y * scale]
		const trace = Array.from({ length: 49 }, (_, index) => {
			const point = motionAt(config, duration * index / 48)
			return `${index ? 'L' : 'M'}${origin + point.x * scale},${ground - point.y * scale}`
		}).join(' ')
		scene = <>
			<path d={`M23 ${ground + 1}Q218 ${ground - 4} ${W - 23} ${ground}`} fill="none" stroke="#625f70" strokeWidth={2} strokeLinecap="round" />
			<path d={`M31 ${ground + 7}l15 -7m2 8 16 -8m2 7 16 -7`} fill="none" stroke="#a19aa9" strokeWidth={1.5} strokeLinecap="round" />
			<path d={trace} fill="none" stroke="#718bc5" strokeDasharray="3 7" strokeLinecap="round" strokeWidth={2.2} />
			{config.kind === 'free-fall' && <>
				<path d={`M${origin - 21} ${ground - 2}V${ground - peak * scale}m-3 5 3 -5 3 5m-6 ${peak * scale - 12} 3 5 3 -5`} fill="none" stroke="#9b6424" strokeWidth={1.6} />
				<text x={origin - 29} y={ground - peak * scale / 2} textAnchor="end">{config.height} m</text>
			</>}
			<text x={W - 25} y={ground + 20} textAnchor="end">Ground</text>
		</>
	}
	const [bodyX, bodyY] = project(x, y)
	function scrub(event: PointerEvent<SVGCircleElement>) {
		if (!onSeek || !event.currentTarget.hasPointerCapture(event.pointerId)) return
		const svg = event.currentTarget.ownerSVGElement
		const transform = svg?.getScreenCTM()
		if (!transform) return
		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse())
		let nearest = t
		let score = Infinity
		for (let index = 0; index <= 120; index++) {
			const sample = motionAt(config, duration * index / 120)
			const [sampleX, sampleY] = project(sample.x, sample.y)
			const distance = (point.x - sampleX) ** 2 + (point.y - sampleY) ** 2 + 0.1 * Math.abs(sample.t - t) / duration
			if (distance < score) { nearest = sample.t; score = distance }
		}
		onSeek(nearest)
	}
	return <svg className="lab-drawing lab-motion-drawing" width={W} height={H} viewBox={`0 0 ${W} ${H}`}
		role="img" aria-label={`${config.kind} at ${t.toFixed(2)} seconds, speed ${speed.toFixed(1)} metres per second`}>
		<g fill="#555269" fontSize={16} fontFamily="tldraw_draw, system-ui">{scene}</g>
		<circle cx={bodyX} cy={bodyY} r={10} fill="#3763ba" stroke="#f9f7f2" strokeWidth={2} />
		{onSeek && <circle cx={bodyX} cy={bodyY} r={19} fill="transparent" className="lab-motion-handle" aria-hidden="true"
			onPointerDown={(event) => { event.stopPropagation(); event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); onSeek(t) }}
			onPointerMove={scrub}><title>Drag along the path</title></circle>}
	</svg>
}

export function MotionLab({ config, onSave }: { config: MotionConfig; onSave(config: MotionConfig): void }) {
	const [draft, setDraft] = useState<MotionConfig>(config)
	const [playing, setPlaying] = useState(false)
	const [time, setTime] = useState(0)
	const [speed, setSpeed] = useState(1)
	const [adjusting, setAdjusting] = useState(false)
	const parametersId = useId()
	const clock = useRef(0)
	const seek = (value: number) => { clock.current = value; setTime(value) }
	useEffect(() => setDraft(config), [config])
	const duration = motionDuration(draft)
	const state = motionAt(draft, time)
	useEffect(() => {
		if (!playing) return
		let frame = 0
		let previous: number | undefined
		let elapsed = clock.current
		function tick(now: number) {
			if (previous !== undefined) elapsed += speed * Math.min(.05, (now - previous) / 1000)
			previous = now
			clock.current = Math.min(elapsed, duration)
			setTime(clock.current)
			if (elapsed >= duration) setPlaying(false)
			else frame = requestAnimationFrame(tick)
		}
		frame = requestAnimationFrame(tick)
		return () => cancelAnimationFrame(frame)
	}, [playing, duration, speed])

	const move = (next: MotionConfig) => { setPlaying(false); seek(0); setDraft(next); onSave(next) }
	const scrub = (value: number) => { setPlaying(false); seek(value) }
	const toggle = () => {
		if (playing) { setPlaying(false); return }
		if (time >= duration) seek(0)
		setPlaying(true)
	}
	return <>
		<MotionDiagram config={draft} time={time} onSeek={scrub} />
		<div className="lab-controls lab-motion-controls">
			<div className="lab-motion-actions">
				<button type="button" className="lab-play" onClick={toggle}>{playing ? <Pause /> : <Play />}{playing ? 'Pause' : 'Play'}</button>
				<button type="button" aria-label="Reset motion" onClick={() => { setPlaying(false); seek(0) }}><RotateCcw /></button>
				<label className="lab-rate"><span className="sr-only">Playback speed</span><select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
					<option value={0.25}>¼×</option><option value={0.5}>½×</option><option value={1}>1×</option>
				</select></label>
				<button type="button" className="lab-adjust" aria-expanded={adjusting} aria-controls={parametersId}
					onClick={() => setAdjusting(!adjusting)}><SlidersHorizontal /> Adjust</button>
			</div>
			<LabRange label="Time" unit="s" min={0} max={duration} step="any" value={state.t} onChange={scrub} />
			<div className="lab-motion-readout">{draft.kind === 'pendulum' ? `Period ${(duration / 2).toFixed(2)} s`
				: `Height ${state.y.toFixed(1)} m`} · Speed {state.speed.toFixed(1)} m/s</div>
			<div id={parametersId} className="lab-motion-parameters" hidden={!adjusting}>
			{draft.kind === 'projectile' && <>
				<MotionParameter label="Launch speed" unit="m/s" min={1} max={50} value={draft.speed} onSave={(speed) => move({ ...draft, speed })} />
				<MotionParameter label="Launch angle" unit="°" min={5} max={85} value={draft.angle} onSave={(angle) => move({ ...draft, angle })} />
			</>}
			{draft.kind === 'free-fall' && <MotionParameter label="Drop height" unit="m" min={1} max={100} value={draft.height} onSave={(height) => move({ ...draft, height })} />}
			{draft.kind === 'pendulum' && <>
				<MotionParameter label="Length" unit="m" min={.2} max={5} value={draft.length} onSave={(length) => move({ ...draft, length })} />
				<MotionParameter label="Release angle" unit="°" min={5} max={30} value={draft.angle} onSave={(angle) => move({ ...draft, angle })} />
			</>}
			<MotionParameter label="Gravity" unit="m/s²" min={1} max={25} value={draft.gravity} onSave={(gravity) => move({ ...draft, gravity })} />
			<p className="lab-assumption">{draft.kind === 'pendulum' ? 'Ideal pendulum. Small-angle approximation.' : 'Ideal motion. Air resistance is ignored.'}</p>
			</div>
		</div>
	</>
}

function MotionParameter({ label, unit, value, min, max, onSave }: {
	label: string; unit: string; value: number; min: number; max: number; onSave(value: number): void
}) {
	const [input, setInput] = useState<string>()
	return <label className="lab-parameter">{label}<span>
		<input type="number" min={min} max={max} step="any" value={input ?? value}
			onChange={(event) => setInput(event.target.value)} onBlur={(event) => {
				const next = event.currentTarget.valueAsNumber
				if (Number.isFinite(next) && next !== value) onSave(Math.max(min, Math.min(max, next)))
				setInput(undefined)
			}} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
		<span>{unit}</span>
	</span></label>
}
