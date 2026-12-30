import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
	ChartLineData01Icon, CheckmarkCircle02Icon, Cursor01Icon, File01Icon, FlaskConicalIcon,
	Key01Icon, Mic01Icon, Notebook01Icon, Orbit01Icon, PauseIcon, PencilIcon,
} from '@hugeicons/core-free-icons'
import { PreviewModal } from './PreviewModal'
import { FeatureFigure } from './FeatureFigure'
import sarvam from './logos/sarvam.svg'

const lesson = [
	{
		label: 'Question',
		image: '/post4.jpeg', crop: { width: 2894, left: 80 },
		alt: 'A Kubernetes diagram beside a question about what replaces a deleted Pod and keeps its address stable.',
	},
	{
		label: 'Feedback',
		image: '/post5.jpeg', crop: { width: 2886, left: 77 },
		alt: 'The agent explains how a ReplicaSet replaces the Pod and a Service keeps the address stable.',
	},
	{
		label: 'Diagram',
		image: '/lesson-vpc.jpg',
		frame: { height: 1005, sidebar: 900, board: [135, 58, 670, 875], tools: 7 },
		alt: 'An AWS network diagram tracing incoming web traffic and outgoing updates through public and private subnets.',
	},
	{
		label: 'Examples',
		image: '/lesson-science.jpg',
		frame: { height: 977, sidebar: 1158, board: [250, 67, 752, 847], tools: 62 },
		alt: 'Diagrams of rocket thrust, staging, and orbit above a lesson on ionic equilibrium in a weak acid.',
	},
	{
		label: 'Steps',
		image: '/lesson-routing.jpg',
		frame: { height: 1040, sidebar: 783, board: [85, 135, 630, 826], tools: 62 },
		alt: 'An AWS routing diagram alongside a seven-step lesson with the security group explanation expanded.',
	},
]

// Coordinates are in source pixels. Keep the tools and tutor at their original scale.
function HeroFrame({ image, alt, frame }: { image: string; alt: string; frame: NonNullable<(typeof lesson)[number]['frame']> }) {
	const { height, sidebar, board, tools } = frame
	const width = height * 9 / 7
	const divider = width - (1600 - sidebar)
	const [x, y, w, h] = board
	const scale = (divider - tools) / w
	const source = <image href={image} width={1600} height={height} />
	return (
		<svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={alt}>
			{source}
			<rect x={tools} y={y} width={divider - tools} height={h} fill="#1b1b1b" />
			<svg x={tools} y={y + h * (1 - scale) / 2} width={w * scale} height={h * scale} viewBox={board.join(' ')}>
				{source}
			</svg>
			<svg x={divider - 110} y={height - 52} width={110} height={52} viewBox={`${sidebar - 110} ${height - 52} 110 52`}>
				{source}
			</svg>
			<svg x={divider} width={1600 - sidebar} height={height} viewBox={`${sidebar} 0 ${1600 - sidebar} ${height}`}>
				{source}
			</svg>
		</svg>
	)
}

export function LessonPreview() {
	const dialog = useRef<HTMLDialogElement>(null)
	const [step, setStep] = useState(2)
	const [hovered, setHovered] = useState(false)
	const [focused, setFocused] = useState(false)
	const [expanded, setExpanded] = useState(false)

	useEffect(() => {
		if (hovered || focused || expanded || matchMedia('(prefers-reduced-motion: reduce)').matches) return
		const timer = window.setTimeout(() => setStep((step + 1) % lesson.length), 5000)
		return () => window.clearTimeout(timer)
	}, [step, hovered, focused, expanded])

	// Only the Kubernetes exports have desktop shadows around the 2754 x 2142 window.
	const screenshots = lesson.map(({ image, alt, crop, frame }, index) => (
		<span key={image} className="lesson-slide" aria-hidden={step !== index}>
			{frame ? (
				<HeroFrame image={image} alt={alt} frame={frame} />
			) : (
				<img src={image} alt={alt} fetchPriority={index === 0 ? 'high' : 'low'}
					style={crop && { width: `${100 * crop.width / 2754}%`, left: `${-100 * crop.left / 2754}%`, top: `${-100 * 74 / 2142}%` }} />
			)}
		</span>
	))
	const switcher = (
		<div className="lesson-switcher" role="group" aria-label="Lesson preview">
			{lesson.map(({ label }, index) => (
				<button key={label} aria-pressed={step === index} onClick={() => setStep(index)}>
					{label}
				</button>
			))}
		</div>
	)
	return (
		<figure id="showcase" className="preview" style={{ '--step': step } as CSSProperties}
			onPointerEnter={event => setHovered(event.pointerType !== 'touch')}
			onPointerLeave={() => setHovered(false)}
			onFocus={event => setFocused(event.target.matches(':focus-visible'))}
			onBlur={() => setFocused(false)}>
			<button className="workspace" aria-haspopup="dialog" aria-label="Enlarge lesson screenshot"
				onClick={() => {
					dialog.current?.showModal()
					setExpanded(true)
				}}>
				{screenshots}
			</button>
			<PreviewModal dialog={dialog} label="Lesson screenshot" controls={switcher} onClose={() => setExpanded(false)}>
				{screenshots}
			</PreviewModal>
			<figcaption>{switcher}</figcaption>
		</figure>
	)
}

const workspace = [
	{
		shape: 'question', icon: File01Icon,
		title: 'Bring your question.',
		description: 'Type a question, sketch an idea, or upload a worksheet, PDF, or photo.',
	},
	{
		shape: 'explain', icon: PencilIcon,
		title: 'Follow a visual explanation.',
		description: 'See diagrams and equations take shape as Socratica explains each step.',
	},
	{
		shape: 'ask', icon: Cursor01Icon,
		title: 'Explore any detail.',
		description: 'Select part of the board, ask a follow-up, and edit the explanation together.',
	},
	{
		shape: 'interrupt', icon: PauseIcon,
		title: 'Ask mid-lesson.',
		description: 'Pause to ask why a step works. When you’re ready, pick up right where you left off.',
	},
	{
		shape: 'feedback', icon: CheckmarkCircle02Icon,
		title: 'Check your reasoning.',
		description: 'Socratica asks you a question and waits for your answer. If you miss a step, it explains why.',
	},
	{
		shape: 'simulate', icon: FlaskConicalIcon,
		title: 'Run interactive simulations.',
		description: 'Adjust gravity or a pendulum’s length to see how long each swing takes.',
	},
	{
		shape: 'models', icon: Key01Icon,
		title: 'Choose your AI model.',
		description: 'Connect Codex, Claude Code or Antigravity, or use an OpenAI, Anthropic or Google API key.',
	},
	{
		shape: 'resume', icon: Notebook01Icon,
		title: 'Keep your work together.',
		description: 'Reopen a chat to pick up the conversation and its whiteboard on the same device.',
	},
] as const

const roadmap = [
	{
		shape: 'graph', icon: ChartLineData01Icon,
		title: 'Graphs you can interact with.',
		description: 'Plot equations, adjust variables, and see what changes. An integrated graphing workspace, inside your notebook.',
	},
	{
		shape: 'geometry', icon: Orbit01Icon,
		title: 'Explore geometry in 3D.',
		description: 'Work through spatial diagrams with clear dimensions, labels, and geometric relationships.',
	},
	{
		shape: 'voice', icon: Mic01Icon,
		title: 'A voice for India.',
		description: 'Speak naturally, learn in Indian languages. Native voice conversations powered by Sarvam AI.',
	},
] as const

export function Capabilities() {
	return (
		<>
			<section className="container section" id="capabilities" aria-labelledby="capabilities-title">
				<h2 id="capabilities-title">Working with your tutor</h2>
				<div className="feature-list">
					{workspace.map(({ shape, icon, title, description }) => (
						<article key={shape}>
							<FeatureFigure shape={shape}><HugeiconsIcon icon={icon} size={56} /></FeatureFigure>
							<div>
								<h3>{title}</h3>
								<p>{description}</p>
							</div>
						</article>
					))}
				</div>
			</section>
			<section className="container section" id="coming-soon" aria-labelledby="roadmap-title">
				<h2 id="roadmap-title">In development</h2>
				<div className="roadmap">
					{roadmap.map(({ shape, icon, title, description }) => (
						<article key={shape}>
							<div className="roadmap-art">
								<FeatureFigure shape={shape}><HugeiconsIcon icon={icon} size={80} /></FeatureFigure>
								{shape === 'geometry' && <span>x² + y² + z² = r²</span>}
							</div>
							<div className="roadmap-copy">
								<h3>{title}</h3>
								<p>{description}</p>
								{shape === 'voice' && (
									<a className="credit" href="https://www.sarvam.ai/" target="_blank" rel="noreferrer">
										Powered by <img src={sarvam} alt="Sarvam AI" width="104" height="24" />
									</a>
								)}
							</div>
						</article>
					))}
				</div>
			</section>
		</>
	)
}
