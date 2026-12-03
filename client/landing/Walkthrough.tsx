import { useId, useState } from 'react'
import { motion } from 'motion/react'
import { Laptop, MessageCircle, MousePointer2, Router, Server } from 'lucide-react'

const steps = [
	{ title: 'Start a chat', copy: 'Ask your question in your own words.' },
	{ title: 'See the explanation', copy: 'Follow along as the tutor draws the idea on your whiteboard.' },
	{ title: 'Point and ask', copy: 'Select the part you want to understand and ask a follow-up.' },
]

function NetworkDrawing({ selected }: { selected: boolean }) {
	return <div className="network-drawing" aria-label="Your laptop connects to the router, which sends the request on to a server.">
		<div><Laptop aria-hidden="true"/><span>Laptop</span></div><i aria-hidden="true"/>
		<div className={selected ? 'diagram-selection' : ''}><Router aria-hidden="true"/><span>Router</span>{selected && <MousePointer2 className="diagram-pointer" aria-hidden="true"/>}</div><i aria-hidden="true"/>
		<div><Server aria-hidden="true"/><span>Server</span></div>
	</div>
}

export function Walkthrough() {
	const [step,setStep] = useState(0)
	const panel = useId()
	return <section id="how-it-works" className="chapter wrap">
		<p className="eyebrow">How it works</p><h2>Talk it through. <em>Draw it out.</em></h2>
		<div className="walk-grid">
			<div className="walk-list">{steps.map((s,i) => <div key={s.title} className={'walk-row'+(step===i?' current':'')}>
				<button type="button" aria-pressed={step===i} aria-controls={panel} onPointerMove={e=>{if(e.pointerType==='mouse')setStep(i)}} onFocus={()=>setStep(i)} onClick={()=>setStep(i)}>{s.title}</button>
				<div className="walk-detail" aria-hidden={step!==i}><div><p>{s.copy}</p></div></div>
			</div>)}</div>
			<div id={panel} className="demo-sheet" role="region" aria-label={'Example. '+steps[step].title}>
				<motion.div className="demo-scene" key={step} initial={{opacity:.3,y:4}} animate={{opacity:1,y:0}} transition={{duration:.19}}>
					<p className="demo-question">{step === 2 ? 'What does this router do?' : 'How does my laptop reach a website?'}</p>
					{step === 0 ? <div className="demo-chat"><MessageCircle aria-hidden="true"/><p>Let’s trace the path your request takes.</p></div> : <NetworkDrawing selected={step===2}/>}
					{step === 2 && <p className="demo-answer">The router sends your request toward the server and directs the reply back to your laptop.</p>}
				</motion.div>
			</div>
		</div>
	</section>
}
