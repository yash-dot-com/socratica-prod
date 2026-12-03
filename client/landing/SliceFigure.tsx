import { useId, useState } from 'react'

const radius = 116
const tilt = 0.29
const tau = Math.PI * 2
const range = (count: number) => Array.from({ length: count }, (_, index) => index)

function ring(height: number) {
	const width = radius * Math.sqrt(1 - height * height)
	return { cy: -radius * Math.cos(tilt) * height, rx: width, ry: width * Math.sin(tilt) }
}

function meridian(angle: number) {
	return range(67).map(i => {
		const latitude = (i / 66 - 0.5) * Math.PI
		const x = radius * Math.cos(latitude) * Math.cos(angle)
		const y = -radius * Math.sin(latitude) * Math.cos(tilt) + radius * Math.cos(latitude) * Math.sin(angle) * Math.sin(tilt)
		return (i ? 'L' : 'M') + x.toFixed(2) + ',' + y.toFixed(2)
	}).join(' ')
}

const parallels = range(33).map(i => ring((i - 16) / 17))
const meridians = range(32).map(i => meridian(tau * i / 32))

export default function SliceFigure() {
	const [position, setPosition] = useState(32)
	const id = useId()
	const cut = ring(position / 100)
	const width = Math.round(100 * cut.rx / radius)
	return <figure className="slice-figure">
		<figcaption className="lab-caption"><span className="lab-cross" aria-hidden="true">✳</span> Interactive whiteboard</figcaption>
		<svg className="slice-plot" viewBox="0 0 440 290" role="img" aria-label={'Cross section of a sphere. Slice width is ' + width + '% of its widest diameter.'}>
			<defs>
				<radialGradient id={id + '-body'} cx="33%" cy="28%" r="78%">
					<stop stopColor="#eaa164" stopOpacity=".32"/><stop offset=".53" stopColor="#b16032" stopOpacity=".21"/><stop offset="1" stopColor="#69391f" stopOpacity=".45"/>
				</radialGradient>
				<linearGradient id={id + '-disk'} x2="1" y2="1" gradientUnits="objectBoundingBox">
					<stop stopColor="#ffe4a6"/><stop offset=".52" stopColor="#ffb65f"/><stop offset="1" stopColor="#e87b39"/>
				</linearGradient>
			</defs>
			<g transform="translate(218 145) rotate(-15)" fill="none">
				<path d="M-180 0H174M0 -144V145" stroke="#73817c" strokeDasharray="3 5" opacity=".62"/>
				<circle r={radius} fill={'url(#' + id + '-body)'} stroke="#e8ad77"/>
				{meridians.map((d,i) => <path key={i} d={d} stroke="#edac70" strokeWidth=".63" opacity={i < 16 ? '.65' : '.26'}/>)}
				{parallels.map((r,i) => <ellipse key={i} {...r} stroke="#f2b780" strokeWidth=".85" opacity=".86"/>)}
				<ellipse {...cut} fill={'url(#' + id + '-disk)'} fillOpacity=".91" stroke="#ffe5b3" strokeWidth="1.8"/>
				<path d={'M' + (-cut.rx) + ' ' + cut.cy + 'h' + (2 * cut.rx)} stroke="#82461e" strokeDasharray="3 3"/>
				<circle cy={cut.cy} r="2.4" fill="#68381e"/>
			</g>
			<g aria-hidden="true" stroke="#929c97" fill="none" opacity=".55">
				<path d="M35 46v10m-5-5h10M405 230v10m-5-5h10"/>
			</g>
		</svg>
		<div className="slice-controls">
			<div><label htmlFor={id}>Move the slice</label><output htmlFor={id}>{width}% of full width</output></div>
			<input id={id} type="range" min="-98" max="98" value={position} onChange={e => setPosition(e.currentTarget.valueAsNumber)} aria-valuetext={(position === 0 ? 'At the center' : Math.abs(position) + '% ' + (position > 0 ? 'above' : 'below') + ' center') + ', ' + width + '% of full width'}/>
		</div>
	</figure>
}
