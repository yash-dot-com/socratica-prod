import { useId, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { RotateCcw } from 'lucide-react'
import { motionAt, motionDuration } from '../labs/motionMath'

const stages = ['Why does a basketball shot curve?', 'What changes if you aim higher?', 'What happens at the top?']
const notes = ['The ball moves forward as gravity pulls it down.', 'Keep the speed the same and change the angle.', 'At the top, the ball still moves forward. Gravity still pulls down.']

export default function ShotBoard({ step = 0, hero = false }: { step?: number; hero?: boolean }) {
	const [angle, setAngle] = useState(step === 1 ? 56 : 48)
	const [replay, setReplay] = useState(0)
	const reduce = useReducedMotion()
	const id = useId()
	const config = { kind: 'projectile' as const, speed: 8.27, angle, gravity: 9.81 }
	const duration = motionDuration(config)
	const point = (t: number) => {
		const p = motionAt(config,t)
		return { x: 42 + p.x * 68, y: 190 - p.y * 68 }
	}
	const points = Array.from({length: 53}, (_, i) => point(duration * i / 52))
	const path = points.map((p,i) => (i ? 'L' : 'M') + p.x.toFixed(2) + ',' + p.y.toFixed(2)).join(' ')
	const apex = points[26]
	const ballPath = points.slice(0, step === 2 ? 27 : replay === 0 && hero ? 21 : 42)
	const rest = step === 2 ? apex : points[19]
	return <figure className={'shot-board' + (hero ? ' hero-sheet' : '')}>
		<figcaption><span className="board-lights" aria-hidden="true"><i/><i/><i/></span><span>{hero ? 'Socratica whiteboard' : 'Physics notebook'}</span></figcaption>
		<div className="shot-paper">
			<h3>{stages[step]}</h3>
			<svg className="shot-diagram" viewBox="0 0 520 215" role="img" aria-label={'A basketball follows a curved path at a launch angle of ' + angle + ' degrees.'}>
				<defs><pattern id={id+'-net'} width="10" height="10" patternUnits="userSpaceOnUse"><path d="m0 0 10 10m0-10L0 10" fill="none" stroke="#6c89d6" strokeWidth="1"/></pattern></defs>
				<g fill="none" stroke="#9aafe2" strokeWidth="1.2">
					<path d="M18 201h475m-395-7-14 7m277-7 20 7m-200-7c20 8 77 8 98 0"/>
					<path d="M438 49v144l7 4V46z" fill="#d9e3ff"/><path d="M429 48l8-4 36 8v66l-9 4-35-10z" fill="#d2dfff" stroke="#4671cf"/>
					<path d="m429 48 35 9v65m0-65 9-5m-35 30 17 4v17l-17-4z" stroke="#4671cf"/>
					<path d="m389 100 6 24q12 5 22 0l7-24" fill={'url(#'+id+'-net)'}/>
					<ellipse cx="407" cy="99" rx="19" ry="4" fill="#eef4ff" stroke="#234cbd" strokeWidth="2.3"/>
				</g>
				<motion.path key={angle} d={path} fill="none" stroke="#507dde" strokeWidth="2" strokeDasharray="3 5"
					initial={reduce ? false : {opacity: .25}} animate={{opacity: 1}}/>
				{points.filter((_,i) => i % 6 === 0).map((p,i) => <circle key={i} cx={p.x} cy={p.y} r="2.6" fill="#547cdb"/>)}
				<g stroke="#2d5ed2" fill="none" strokeWidth="1.5"><path d="M42 190h40"/><path d={'M42 190l'+(36*Math.cos(angle*Math.PI/180))+','+(-36*Math.sin(angle*Math.PI/180))}/></g>
				<text x="59" y="187" className="shot-angle">{angle}°</text>
				{step === 2 && <g stroke="#173b99" strokeWidth="2" fill="none"><path d={'M'+(apex.x+16)+' '+apex.y+'h48l-6 -4m6 4-6 4'}/><path d={'M'+apex.x+' '+(apex.y+14)+'v37l-4 -6m4 6 4-6'}/></g>}
				<motion.g key={angle+'-'+step+'-'+replay} initial={reduce ? false : {x:points[0].x,y:points[0].y}}
					animate={reduce ? {x:rest.x,y:rest.y} : {x:ballPath.map(p=>p.x),y:ballPath.map(p=>p.y)}}
					transition={{duration:reduce ? 0 : 1.35,ease:'linear'}}>
					<circle r="10" fill="#6594ff" stroke="#143d9c" strokeWidth="1.7"/>
					<path d="M-9-2q8 4 18 3M-2-9Q3 0 3 9M-7-7q8 3 12-1M-7 7q0-6 6-7" fill="none" stroke="#153c92" strokeWidth="1.2"/>
				</motion.g>
			</svg>
		</div>
		{(hero || step===1) && <div className="shot-adjust"><label htmlFor={id}>Shot angle</label><input id={id} type="range" min="32" max="65" value={angle} onChange={e=>setAngle(e.currentTarget.valueAsNumber)}/><output htmlFor={id}>{angle}°</output><button type="button" onClick={()=>setReplay(n=>n+1)} aria-label="Replay shot" title="Replay shot"><RotateCcw size={17}/></button></div>}
		{!hero && <p className="shot-note">{notes[step]}</p>}
	</figure>
}
