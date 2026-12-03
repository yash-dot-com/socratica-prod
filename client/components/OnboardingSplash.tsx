import { useEffect, type RefObject } from 'react'
import { Button } from './ui/button'
import { DialogTitle } from './ui/dialog'

import { WireframeFigure, type WireframeShape } from './WireframeFigure'
import './onboarding.css'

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

type FigurePosition = { figure: WireframeShape; x: number; y: number; tilt: number }

function SplashFigures({ positions }: { positions: readonly FigurePosition[] }) {
	return <div className="onboarding-figures" aria-hidden="true">
		{positions.map(({ figure, x, y, tilt }, index) => (
			<WireframeFigure key={figure} figure={figure} tilt={tilt} style={{
				left: x + '%', top: y + '%', animationDelay: -index * 1.7 + 's',
			}}/>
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
					<Button className="onboarding-start" onClick={onStart}>Get started</Button>
				</div>
			</div>
			<SplashFigures positions={lowerFigures} />
		</div>
	)
}
