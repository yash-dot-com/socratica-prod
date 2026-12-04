import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { SphereSliceConfig } from '../../shared/types/InteractiveShape'
import type { LabColorMode } from './palette'
import './sphere-slice.css'

const baseView = { yaw: .45, pitch: .27 }
const R = 84, cx = 110, cy = 113
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
const format = (n: number) => n.toFixed(2).replace('-', '−')

type Gesture = { id: number; slicing: boolean; x: number; y: number }
type Props = {
	height: number; colorMode: LabColorMode; view?: typeof baseView
	onDragStart?(e: PointerEvent<SVGSVGElement>): void
	onDrag?(e: PointerEvent<SVGSVGElement>): void
	onFinish?(): void
}

export function SphereFigure({ height, colorMode, view = baseView, onDragStart, onDrag, onFinish }: Props) {
	const dark = colorMode === 'dark'
	const line = dark ? '#8fbaff' : '#345eb7', ink = dark ? '#edf1fc' : '#20283a'
	const accent = dark ? '#db9fff' : '#8151bc'
	const section = R * Math.sqrt(Math.max(0, 1 - height*height))
	const sin = Math.sin(view.pitch), cos = Math.cos(view.pitch)
	const sliceY = cy - R * height * cos
	const meridian = Array.from({length: 73}, (_, i) => {
		const t = Math.PI * i / 36
		const x = cx + R * Math.cos(t) * Math.cos(view.yaw)
		const y = cy + R * (Math.cos(t)*Math.sin(view.yaw)*sin - Math.sin(t)*cos)
		return (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)
	}).join(' ')
	return <svg viewBox="0 0 224 222" className="sphere-slice-figure" role="img"
		aria-label="Sphere with a movable circular cross-section" onPointerDown={onDragStart} onPointerMove={onDrag}
		onPointerUp={onFinish} onLostPointerCapture={onFinish}>
		<g fill="none" stroke={line} strokeWidth="1.35">
			<circle cx={cx} cy={cy} r={R} />
			<ellipse cx={cx} cy={cy} rx={R} ry={R*sin} opacity=".54" strokeDasharray="4 3"/>
			<path d={meridian} opacity=".54"/>
			<path d={'M'+cx+' '+(cy-R-10)+'v'+(2*R+20)} opacity=".56"/>
		</g>
		<g data-slice-handle="" style={{cursor: 'ns-resize'}}>
			<ellipse cx={cx} cy={sliceY} rx={section} ry={Math.max(.25,section*sin)} fill={accent} fillOpacity=".26" stroke={accent} strokeWidth="1.8"/>
			<path d={'M'+cx+' '+sliceY+'h'+section} stroke={accent} strokeDasharray="3 3"/>
			<circle cx={cx} cy={sliceY} r="3.7" fill={accent}/>
			<circle cx={cx} cy={sliceY} r="12" fill="transparent"/>
		</g>
		<text x={cx+6} y={cy-R-8} fill={ink} fontFamily="Georgia, serif" fontSize="13" fontStyle="italic">h</text>
	</svg>
}

// Static MathML keeps fractions, radicals and exponents legible while the values change.
const radiusFormula = '<math><msub><mi>r</mi><mtext>slice</mtext></msub><mo>=</mo><msqrt><mrow><msup><mi>r</mi><mn>2</mn></msup><mo>−</mo><msup><mi>h</mi><mn>2</mn></msup></mrow></msqrt></math>'
const areaFormula = '<math><mi>A</mi><mo>=</mo><mi>π</mi><mo>(</mo><msup><mi>r</mi><mn>2</mn></msup><mo>−</mo><msup><mi>h</mi><mn>2</mn></msup><mo>)</mo></math>'

export function SphereSliceLab({config, colorMode, onSave}: {
	config: SphereSliceConfig; colorMode: LabColorMode; onSave(config: SphereSliceConfig): void
}) {
	const [height, setHeight] = useState(config.height)
	const heightRef = useRef(height)
	const [view, setView] = useState(baseView)
	const gesture = useRef<Gesture | null>(null)
	useEffect(() => { setHeight(config.height); heightRef.current = config.height }, [config.height])
	function change(value: number) {
		const next = clamp(value,-1,1)
		heightRef.current = next
		setHeight(next)
	}
	function start(e: PointerEvent<SVGSVGElement>) {
		if (e.button || !e.isPrimary) return
		e.preventDefault()
		e.currentTarget.setPointerCapture(e.pointerId)
		gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, slicing: !!(e.target as Element).closest('[data-slice-handle]') }
	}
	function move(e: PointerEvent<SVGSVGElement>) {
		const g = gesture.current
		if (!g || g.id !== e.pointerId) return
		const dx = e.clientX - g.x, dy = e.clientY - g.y
		g.x = e.clientX; g.y = e.clientY
		if (g.slicing) {
			const screenScale = Math.max(.01, Math.abs(e.currentTarget.getScreenCTM()?.d ?? 1))
			change(heightRef.current - dy / (screenScale * R * Math.cos(view.pitch)))
		} else setView(v => ({ yaw: v.yaw + dx * .017, pitch: clamp(v.pitch + dy * .009, .07, 1.1) }))
	}
	const save = () => onSave({ ...config, height: heightRef.current })
	const finish = () => { if (gesture.current?.slicing) save(); gesture.current = null }
	return <div className="sphere-slice-lab lab-controls">
		<div className="sphere-slice-body">
			<SphereFigure height={height} view={view} colorMode={colorMode} onDragStart={start} onDrag={move} onFinish={finish}/>
			<div className="sphere-slice-equations">
				<span>Slice radius</span><div dangerouslySetInnerHTML={{__html:radiusFormula}}/>
				<output>{format(Math.sqrt(1-height*height))} r</output>
				<span>Slice area</span><div dangerouslySetInnerHTML={{__html:areaFormula}}/>
				<output>{format(Math.PI*(1-height*height))} r²</output>
			</div>
		</div>
		<label className="sphere-slice-range">Slice height
			<input type="range" min="-1" max="1" step=".01" value={height} aria-label="Slice height"
				onChange={e => change(e.currentTarget.valueAsNumber)} onPointerUp={save} onKeyUp={save} onBlur={save}/>
			<output>{format(height)} r</output>
		</label>
		<p>Drag the purple slice to move it. Drag the sphere to turn it.</p>
	</div>
}
