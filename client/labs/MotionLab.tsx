import { Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { MotionConfig } from '../../shared/types/InteractiveShape'
import { LabRange } from './LabRange'
import { motionAt, motionDuration } from './motionMath'

const W = 468, H = 224
const ground = 199

export function MotionDiagram({ config, time = 0 }: { config: MotionConfig; time?: number }) {
	const { x, y, t, speed } = motionAt(config, time)
	const duration = motionDuration(config)
	let scene
	if (config.kind === 'pendulum') {
		const scale = 145 / config.length
		const start = motionAt(config, 0)
		const pivotX = W / 2, pivotY = 27
		const bobX = pivotX + x * scale, bobY = pivotY - y * scale
		scene = <>
			<path d={`M${pivotX + start.x * scale} ${pivotY - start.y * scale} A145 145 0 0 1 ${pivotX - start.x * scale} ${pivotY - start.y * scale}`} fill="none" stroke="#bdafd4" strokeWidth={2} strokeDasharray="5 4" />
			<path d={`M${pivotX} ${pivotY}V${pivotY + 151}`} stroke="#a399b3" strokeDasharray="4 5" />
			<rect x={pivotX - 40} y={pivotY - 4} width={80} height={8} rx={4} fill="#625a73" />
			<path d={`M${pivotX} ${pivotY} L${bobX} ${bobY}`} stroke="#56378a" strokeWidth={3} />
			<circle cx={bobX} cy={bobY} r={11} fill="#673ab2" stroke="white" strokeWidth={2} />
		</>
	} else {
		const range = motionAt(config, duration).x
		const peak = config.kind === 'free-fall' ? config.height : motionAt(config, duration / 2).y
		const scale = Math.min((W - 95) / Math.max(range, .1), 156 / Math.max(peak, .1))
		const origin = config.kind === 'free-fall' ? W / 2 : (W - range * scale) / 2
		const trace = Array.from({ length: 49 }, (_, index) => {
			const point = motionAt(config, duration * index / 48)
			return `${index ? 'L' : 'M'}${origin + point.x * scale},${ground - point.y * scale}`
		}).join(' ')
		scene = <>
			<path d={`M30 ${ground}H${W - 30}`} fill="none" stroke="#787084" strokeWidth={1.5} />
			<path d={trace} fill="none" stroke="#ad96d0" strokeDasharray="5 4" strokeWidth={2} />
			<circle cx={origin + x * scale} cy={ground - y * scale} r={9} fill="#673ab2" stroke="white" strokeWidth={2} />
			<text x={W - 32} y={ground + 15} textAnchor="end" fill="#625a73" fontSize={11}>Ground</text>
		</>
	}
	return <svg className="lab-drawing lab-motion-drawing" width={W} height={H} viewBox={`0 0 ${W} ${H}`}
		role="img" aria-label={`${config.kind} at ${t.toFixed(2)} seconds, speed ${speed.toFixed(1)} metres per second`}>
		<rect width={W} height={H} rx={9} fill="#fbfafc" />
		{scene}
	</svg>
}

export function MotionLab({ config, onSave }: { config: MotionConfig; onSave(config: MotionConfig): void }) {
	const [draft, setDraft] = useState<MotionConfig>(config)
	const [playing, setPlaying] = useState(false)
	const [time, setTime] = useState(0)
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
			if (previous !== undefined) elapsed += Math.min(.05, (now - previous) / 1000)
			previous = now
			clock.current = Math.min(elapsed, duration)
			setTime(clock.current)
			if (elapsed >= duration) setPlaying(false)
			else frame = requestAnimationFrame(tick)
		}
		frame = requestAnimationFrame(tick)
		return () => cancelAnimationFrame(frame)
	}, [playing, duration])

	const move = (next: MotionConfig) => { setPlaying(false); seek(0); setDraft(next) }
	const save = () => onSave(draft)
	const toggle = () => {
		if (playing) { setPlaying(false); return }
		if (time >= duration) seek(0)
		setPlaying(true)
	}
	return <>
		<MotionDiagram config={draft} time={time} />
		<div className="lab-controls">
			<div className="lab-motion-actions">
				<button type="button" className="lab-play" onClick={toggle}>{playing ? <Pause /> : <Play />}{playing ? 'Pause' : 'Play'}</button>
				<button type="button" aria-label="Reset motion" onClick={() => { setPlaying(false); seek(0) }}><RotateCcw /></button>
				<span className="lab-motion-readout">{draft.kind === 'pendulum' ? `Period ${(duration / 2).toFixed(2)} s`
					: `Height ${state.y.toFixed(1)} m`} · ${state.speed.toFixed(1)} m/s</span>
			</div>
			<LabRange label="Time" unit="s" min={0} max={duration} step="any" value={state.t} onChange={(value) => { setPlaying(false); seek(value) }} />
			{draft.kind === 'projectile' && <>
				<LabRange label="Launch speed" unit="m/s" min={1} max={50} step={1} value={draft.speed} onChange={(speed) => move({ ...draft, speed })} onCommit={save} />
				<LabRange label="Launch angle" unit="°" min={5} max={85} step={1} value={draft.angle} onChange={(angle) => move({ ...draft, angle })} onCommit={save} />
			</>}
			{draft.kind === 'free-fall' && <LabRange label="Drop height" unit="m" min={1} max={100} step={1} value={draft.height} onChange={(height) => move({ ...draft, height })} onCommit={save} />}
			{draft.kind === 'pendulum' && <>
				<LabRange label="Length" unit="m" min={.2} max={5} step={.1} value={draft.length} onChange={(length) => move({ ...draft, length })} onCommit={save} />
				<LabRange label="Release angle" unit="°" min={5} max={30} step={1} value={draft.angle} onChange={(angle) => move({ ...draft, angle })} onCommit={save} />
			</>}
			<LabRange label="Gravity" unit="m/s²" min={1} max={25} step={.01} value={draft.gravity} onChange={(gravity) => move({ ...draft, gravity })} onCommit={save} />
			<p className="lab-assumption">{draft.kind === 'pendulum' ? 'Ideal pendulum. Small-angle approximation.' : 'Ideal motion. Air resistance is ignored.'}</p>
		</div>
	</>
}
