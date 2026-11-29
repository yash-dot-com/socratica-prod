import { useRef } from 'react'
import { cn } from 'cn'
import { Button, buttonVariants } from './ui/button'
import { DialogContent, DialogTitle } from './ui/dialog'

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
		<path className="hidden-edge" d="M25 85A35 13.7 0 0 1 95 85" />
		<path d="M25 35V85A35 13.7 0 0 0 95 85V35" />
		<ellipse cx="60" cy="35" rx="35" ry="13.7" />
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
	axes: <>
		<path d="M59 63V17m-3.5 7L59 17l3.5 7 M59 63l43 11.3m-6-5.2 6 5.2-7.7 1.4 M59 63L30 79.8l4.3-6.5 M30 79.8l7.8-.5" />
		<g className="axis-letters"><text x="56" y="12">z</text><text x="106" y="80">x</text><text x="20" y="89">y</text></g>
	</>,
}

const positions = [
	{ figure: 'cone', x: 20, y: 26, size: 12, tilt: 9 },
	{ figure: 'sphere', x: 54, y: 15, size: 9, tilt: 18 },
	{ figure: 'cube', x: 83, y: 32, size: 11, tilt: -12 },
	{ figure: 'parabola', x: 15, y: 70, size: 10, tilt: 0 },
	{ figure: 'cylinder', x: 44, y: 84, size: 9, tilt: -5 },
	{ figure: 'axes', x: 78, y: 71, size: 10, tilt: -6 },
] as const

export function OnboardingSplash({ onStart }: { onStart(): void }) {
	const title = useRef<HTMLHeadingElement>(null)
	return <DialogContent className="app-ui onboarding-screen" showCloseButton={false} initialFocus={title}>
		<div className="onboarding-figures" aria-hidden="true">
			{positions.map(({ figure, x, y, size, tilt }, index) => (
				<svg key={figure} viewBox="0 0 120 120" focusable="false" style={{
					left: x + '%', top: y + '%', width: `clamp(min(64px, ${2 * size}vw), ${size}vw, min(22vh, 208px))`,
					animationDelay: -index * 1.7 + 's', animationDuration: (7 + index % 4) + 's',
				}}>
					<g transform={`rotate(${tilt} 60 60)`}>{figures[figure]}</g>
				</svg>
			))}
		</div>
		<div className="onboarding-brand">
			<DialogTitle tabIndex={-1} ref={title}>Socratica</DialogTitle>
			<p className="onboarding-credit">powered by tldraw</p>
			<div className="onboarding-splash-actions">
				<Button className="onboarding-start" onClick={onStart}>Get started</Button>
				<a className={cn(buttonVariants({ variant: 'outline' }), 'no-underline')} data-button-variant="outline"
					href="https://www.tldraw.com/" target="_blank" rel="noreferrer">
					Check out tldraw
				</a>
			</div>
		</div>
	</DialogContent>
}
