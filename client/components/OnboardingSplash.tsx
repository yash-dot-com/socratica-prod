import { useEffect, type RefObject } from 'react'
import { cn } from 'cn'
import { Button, buttonVariants } from './ui/button'
import { DialogTitle } from './ui/dialog'

import './onboarding.css'

// Orthographic wireframes viewed at 34° azimuth and 23° elevation.
// Each physical edge is drawn once. Dashed segments sit behind the visible faces.
const figures = {
	cube: <>
		<path className="hidden-edge" d="M51.4 13.2V72.1L15.6 92.8 M51.4 72.1L104.4 86.1" />
		<path d="M51.4 13.2L104.4 27.2V86.1L68.6 106.8L15.6 92.8V33.9Z M15.6 33.9L68.6 47.9L104.4 27.2 M68.6 47.9V106.8" />
	</>,
	cone: <>
		<path className="hidden-edge" d="M19.9 79.4A41 16 0 0 1 100.1 79.4" />
		<path d="M60 12L19.9 79.4A41 16 0 1 0 100.1 79.4Z" />
	</>,
	cylinder: <>
		<path className="hidden-edge" d="M25 95A35 13.7 0 0 1 95 95" />
		<path d="M25 23V95A35 13.7 0 0 0 95 95V23" />
		<ellipse cx="60" cy="23" rx="35" ry="13.7" />
	</>,
	pyramid: <>
		<path className="hidden-edge" d="M15 78L60 52.02L105 78" />
		<path d="M60 14L15 78L60 103.98L105 78Z M60 14V103.98" />
	</>,
	sphere: <>
		<path className="hidden-edge" d="M15 60A45 17.6 0 0 1 105 60" />
		<path className="surface-line" d="M15 60A45 17.6 0 0 0 105 60" />
		<g transform="rotate(104.8 60 60)">
			<path className="hidden-edge" d="M15 60A45 23.2 0 0 1 105 60" />
			<path className="surface-line" d="M15 60A45 23.2 0 0 0 105 60" />
		</g>
		<circle cx="60" cy="60" r="45" />
	</>,
	parabola: <>
		<path className="surface-line" d="M12 66H105l-5-3 M105 66l-5 3 M60 98V13l-3 5 M60 13l3 5" />
		<path d="M22 25Q60 139 98 25" />
		<g className="axis-letters"><text x="105" y="79">x</text><text x="68" y="17">y</text></g>
	</>,
}

const upperFigures = [
	{ figure: 'cone', x: 23, y: 72, tilt: 9 },
	{ figure: 'sphere', x: 51, y: 60, tilt: 18 },
	{ figure: 'cube', x: 78, y: 74, tilt: -12 },
] as const

const lowerFigures = [
	{ figure: 'parabola', x: 24, y: 30, tilt: 0 },
	{ figure: 'pyramid', x: 51, y: 39, tilt: 0 },
	{ figure: 'cylinder', x: 76, y: 28, tilt: -5 },
] as const

type FigurePosition = { figure: keyof typeof figures; x: number; y: number; tilt: number }

function SplashFigures({ positions }: { positions: readonly FigurePosition[] }) {
	return <div className="onboarding-figures" aria-hidden="true">
		{positions.map(({ figure, x, y, tilt }, index) => (
			<svg key={figure} data-figure={figure} viewBox="0 0 120 120" focusable="false" style={{
				left: x + '%', top: y + '%', animationDelay: -index * 1.7 + 's',
			}}>
				<g transform={`rotate(${tilt} 60 60)`}>{figures[figure]}</g>
			</svg>
		))}
	</div>
}

export function OnboardingSplash({ onStart, title }: { onStart(): void; title: RefObject<HTMLHeadingElement | null> }) {
	useEffect(() => { title.current?.focus() }, [title])
	return (
		<div className="onboarding-brand">
			<SplashFigures positions={upperFigures} />
			<div>
				<DialogTitle tabIndex={-1} ref={title}>Socratica</DialogTitle>
				<p className="onboarding-credit">powered by tldraw</p>
				<div className="onboarding-splash-actions">
					<a className={cn(buttonVariants({ variant: 'outline' }), 'no-underline')} data-button-variant="outline"
						href="https://www.tldraw.com/" target="_blank" rel="noreferrer">
						Check out tldraw
					</a>
					<Button className="onboarding-start" onClick={onStart}>Get started</Button>
				</div>
			</div>
			<SplashFigures positions={lowerFigures} />
		</div>
	)
}
