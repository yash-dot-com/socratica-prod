import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { motion } from 'motion/react'
import { applyAppearance, readAppearance, saveAppearance, type Appearance } from '../appearance'
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from '../components/ui/popover'
import sarvamIcon from './sarvam-logomark.svg?url'
import bolnaIcon from './bolna-brand.png'
import openaiIcon from './openai-brand.svg?url'
import brandArt from './landing-brands.svg?url'
import claudeIcon from './claude-mark.svg?no-inline'
import geminiIcon from './gemini-mark.svg?no-inline'

const tools = [
	{ name: 'tldraw', id: 'tldraw', role: 'You and the tutor can draw, select and edit shapes on the same canvas.', ring: 1, phase: 49 },
	{ name: 'Sarvam AI', id: 'sarvam', image: sarvamIcon, role: 'Turns your spoken question into text and reads the tutor’s reply aloud.', ring: 2, phase: 76 },
	{ name: 'OpenAI', id: 'openai', image: openaiIcon, role: 'GPT models explain your question and send drawing instructions to the board.', ring: 0, phase: 9 },
	{ name: 'Tauri', id: 'tauri', role: 'Brings the Socratica workspace to the desktop app.', ring: 2, phase: 3 },
	{ name: 'Claude', id: 'claude-icon', image: claudeIcon, role: 'Choose Claude as your tutor to explain a question and draw the steps on the board.', ring: 0, phase: 58 },
	{ name: 'Gemini', id: 'google-gemini-icon', image: geminiIcon, role: 'Choose Gemini to talk through a problem and work on a diagram together.', ring: 2, phase: 40 },
	{ name: 'MathJax', id: 'mathjax', role: 'Displays fractions, formulas and equations on the whiteboard.', ring: 1, phase: 89 },
	{ name: 'Bolna', id: 'bolna', image: bolnaIcon, role: 'A voice-agent platform we’re considering for a future version of Socratica.', ring: 1, phase: 25 },
]

function OrbitProduct({ tool, open, setOpen }: {
	tool: (typeof tools)[number]
	open: string | null
	setOpen: React.Dispatch<React.SetStateAction<string | null>>
}) {
	const stop = useRef<HTMLLIElement>(null)
	return <li ref={stop} className={'orbit-stop ring-' + tool.ring} data-open={open === tool.id}
		style={{ '--phase': tool.phase, '--delay': (-tool.phase * 1.2) + 's' } as CSSProperties}>
		<Popover open={open === tool.id} onOpenChange={(next, event) => {
			if (!next && event.reason === 'trigger-hover') return
			setOpen(active => next ? tool.id : active === tool.id ? null : active)
		}}>
			<PopoverTrigger className="planet" openOnHover delay={0} aria-label={tool.name}
				onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setOpen(tool.id) }}>
				{tool.image ? <img src={tool.image} alt=""/> : tool.id === 'tldraw' ? <b>tldraw</b> :
					tool.id === 'mathjax' ? <b className="mathjax-mark">MathJax</b> :
					<svg aria-hidden="true" viewBox="0 0 40 40"><use href={brandArt+'#'+tool.id} width="40" height="40"/></svg>}
			</PopoverTrigger>
			<PopoverContent portalContainer={stop} positionMethod="absolute" className="orbit-popover" side="top" sideOffset={10} initialFocus={false} finalFocus={false}>
				<PopoverTitle>{tool.name}</PopoverTitle>
				<PopoverDescription>{tool.role}</PopoverDescription>
			</PopoverContent>
		</Popover>
	</li>
}

export function ToolOrbit() {
	const root = useRef<HTMLElement>(null)
	const [inView, setInView] = useState(false)
	const [open, setOpen] = useState<string | null>(null)
	useEffect(() => {
		const view = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting))
		view.observe(root.current!)
		return () => view.disconnect()
	}, [])
	return <section ref={root} id="built-with" className="tools-section" data-in-view={inView} aria-labelledby="orbit-heading"
		onPointerLeave={event => { if (event.pointerType === 'mouse' && !event.currentTarget.contains(document.activeElement)) setOpen(null) }}>
		<div className="tools-stage">
			<div className="tools-rings" aria-hidden="true"><i/><i/><i/></div>
			<h2 id="orbit-heading">Built with</h2>
			<ul className="orbit-tracks">
				{tools.map(tool => <OrbitProduct key={tool.id} tool={tool} open={open} setOpen={setOpen}/>)}
			</ul>
		</div>
	</section>
}

const feedbackLink = 'https://github.com/yash-dot-com/socratica-prod/issues/new?title=Feedback%20from%20the%20Socratica%20beta'
// Local design-preview content. Add approved learner quotes here for release.
const quotes = import.meta.env.DEV ? [
	{ name: 'Anushka Sonalekar', role: '10th grader', text: 'I got two answers on my quadratic equations homework. Seeing both places where the graph crossed the x-axis made it click.' },
	{ name: 'Yash Sonalekar', role: 'Engineering student', text: 'System design got easier when I could draw the cache between the server and the database and ask what happens on a cache miss.' },
	{ name: 'Vipul Pawar', role: 'Software engineer', text: 'Following one request through the drawing made it easier to remember what the server does.' },
] : []

function Sticker({index}:{index:number}) {
	const colors=['#ff8d9d','#57dba8','#9bafff']
	const shapes=['M-5 73 16 26 42 25 62 69Z','M4 70V32Q10 4 66 14V69Z','M-4 62 2 32l11 4 5-19 11 10 12-17 10 14 13-7 9 49Z']
	return <svg viewBox="0 0 64 64" className="student-sticker" aria-hidden="true"><rect width="64" height="64" rx="32" fill="#141627"/>
		<svg x="0" y="0" width="64" height="64" style={{borderRadius:'50%'}}><path d={shapes[index]} fill={colors[index]}/></svg>
		<g fill="none" stroke="#151528" strokeWidth="2.5" strokeLinecap="round"><path d="M20 39h4m13 0h4"/>{index===1 ? <path d="m26 47 5 3 5-4"/> : <path d="M26 47q5 5 11-1"/>}</g></svg>
}

export function Testimonials() {
	const [index,setIndex] = useState(0)
	return <section id="feedback" className="testimonials wrap"><h2>Testimonials</h2>
		{quotes.length > 0 ? <div className="testimonial-gallery">
			<div className="quote-stage">
				{quotes.map(quote => <span key={quote.name} className="quote-measure" aria-hidden="true">“{quote.text}”</span>)}
				<blockquote aria-live="polite" aria-atomic="true"><motion.span key={index}
					initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .16 }}>“{quotes[index].text}”</motion.span></blockquote>
			</div>
			<div className="sticker-list" role="group" aria-label="Choose a testimonial">
				{quotes.map((quote, i) => <button type="button" key={quote.name} aria-pressed={index === i}
					aria-label={quote.name + ', ' + quote.role}
					onPointerEnter={event => { if (event.pointerType === 'mouse' || event.pointerType === 'pen') setIndex(i) }}
					onFocus={() => setIndex(i)} onClick={() => setIndex(i)}>
					<Sticker index={i}/><strong>{quote.name}</strong><span>{quote.role}</span>
				</button>)}
			</div>
		</div> : <p>Tried a lesson? Tell us how it went.</p>}
		<a className="quiet-link" href={feedbackLink}>Share your feedback</a></section>
}

function linkedTheme() {
	const value = new URLSearchParams(location.search).get('theme')
	return value === 'light' || value === 'dark' ? value : undefined
}

export function useLandingTheme() {
	const [theme, setTheme] = useState<Appearance>(() => linkedTheme() ?? readAppearance('light'))
	useEffect(() => { applyAppearance(theme) }, [theme])
	useEffect(() => {
		const followLink = () => setTheme(linkedTheme() ?? readAppearance('light'))
		const sync = (e: StorageEvent) => {
			if (!linkedTheme() && (e.key === 'socratica:appearance' || e.key === null)) followLink()
		}
		window.addEventListener('storage', sync)
		window.addEventListener('popstate', followLink)
		return () => {
			window.removeEventListener('storage', sync)
			window.removeEventListener('popstate', followLink)
		}
	}, [])
	function change(next: Appearance) {
		if (linkedTheme()) {
			const url = new URL(location.href)
			url.searchParams.set('theme', next)
			history.replaceState(history.state, '', url)
		}
		saveAppearance(next)
		setTheme(next)
	}
	return { theme, change }
}

function PixelIcon({night}:{night:boolean}) {
	return <svg viewBox="0 0 20 20" width="22" height="22" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">{night
		? <path d="M8 1h3v3H8v6h2v2h2v2h5v-2h2v3h-2v2h-3v2H7v-2H4v-3H2V7h2V4h2V2h2z"/>
		: <path d="M9 0h2v3H9zM9 17h2v3H9zM0 9h3v2H0zM17 9h3v2h-3zM2 2h2v2H2zM16 2h2v2h-2zM2 16h2v2H2zM16 16h2v2h-2zM7 5h6v2h2v6h-2v2H7v-2H5V7h2z"/>}</svg>
}

export function Footer({theme,change}:{theme:Appearance;change:(a:Appearance)=>void}) {
	return <footer className="letter-footer"><section id="early-access" className="beta-section"><div className="beta-invitation"><div className="beta-envelope envelope-left" aria-hidden="true"><i/></div><div className="beta-envelope envelope-right" aria-hidden="true"><i/></div>
		<div className="beta-copy"><h2>Get <em>early access</em><br/>to Socratica.</h2><p>Bring a question. Explore the answer on your whiteboard.</p><a href="/?workspace#onboarding" onClick={() => saveAppearance(theme)}>Try the beta</a></div>
	</div></section>
	<div className="wrap footer-controls">
		<div className="theme-switch" role="group" aria-label="Color theme">{(['light','dark'] as const).map(t=><button key={t} type="button" aria-label={t+' theme'} title={t+' theme'} aria-pressed={theme===t} onClick={()=>change(t)}><PixelIcon night={t==='dark'}/></button>)}</div>
		<div className="footer-team"><a href={`/terms/index.html?theme=${theme}`}>Terms and conditions</a>
			<div id="team"><strong>People behind it</strong><a href="https://github.com/yash-dot-com">Yash Sonalekar</a><a href="https://github.com/wizboltez">Anushka Parkhi</a></div>
		</div>
	</div>
	<a className="recorded-signature" href="#top" aria-label="Socratica, back to top"><svg className="footer-wordmark" viewBox="3.86 -730 3070.14 740" aria-hidden="true"><text x="0" y="0">Socratica</text></svg></a>
	</footer>
}
