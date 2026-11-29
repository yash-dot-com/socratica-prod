import { useRef } from 'react'
import { Button } from './ui/button'
import { DialogContent, DialogTitle } from './ui/dialog'

import './onboarding.css'

const figures = {
	cube: <>
		<path className="hidden-edge" d="M58 11 64 62 19 88 M64 62 109 79" />
		<path pathLength="1" d="m10 38 48-27 41 17 10 51-46 29-44-20z M10 38l43 17 46-27 M53 55l10 53" />
	</>,
	cone: <>
		<path className="hidden-edge" d="M15 79c8-27 72-26 87 1" />
		<path pathLength="1" d="M15 79 66 9l36 71c10 30-80 37-87 4q-1-3 0-5z M66 9l-9 91" />
	</>,
	cylinder: <g transform="rotate(-16 60 60)">
		<ellipse pathLength="1" cx="60" cy="32" rx="32" ry="13" />
		<path pathLength="1" d="M28 32v52a32 13 0 0 0 64 0V32" />
		<path className="hidden-edge" d="M28 84a32 13 0 0 1 64 0" />
	</g>,
	octahedron: <>
		<path className="hidden-edge" d="m57 9 18 42 27 6 M18 59l57-8-13 58" />
		<path pathLength="1" d="m57 9 45 48-40 52-44-50z M57 9l-9 61 14 39 M18 59l30 11 54-13" />
	</>,
	prism: <>
		<path className="hidden-edge" d="m19 88 51-25 18-41 M70 63l34 4" />
		<path pathLength="1" d="m19 88 18-41 16 45z M37 47l51-25 16 45-51 25" />
	</>,
	pyramid: <>
		<path className="hidden-edge" d="m16 80 42-9 42-13 M58 71 47 17" />
		<path pathLength="1" d="m16 80 31-63 53 41-38 34z M47 17l12 31 41 10 M59 48 16 80" />
	</>,
	sphere: <>
		<g className="hidden-edge" transform="rotate(16 60 60)">
			<ellipse cx="60" cy="60" rx="46" ry="12" />
			<ellipse cx="60" cy="60" rx="14" ry="46" />
		</g>
		<circle pathLength="1" cx="60" cy="60" r="46" />
	</>,
	axes: <>
		<path pathLength="1" d="M57 66 51 18l-3 9 8-1-5-8 M57 66l41 14-8-7-2 7 10 0 M57 66 22 91l9-2-4-6-5 8" />
		<circle cx="57" cy="66" r="3" />
		<g className="axis-letters"><text x="46" y="13">z</text><text x="101" y="87">x</text><text x="13" y="103">y</text></g>
	</>,
}

const positions = [
	{ figure: 'sphere', x: 0, y: 0, size: 12 },
	{ figure: 'pyramid', x: 94, y: 0, size: 10 },
	{ figure: 'cone', x: 35, y: 20, size: 12 },
	{ figure: 'cube', x: 76, y: 26, size: 11 },
	{ figure: 'axes', x: 24, y: 62, size: 10 },
	{ figure: 'pyramid', x: 70, y: 56, size: 9 },
	{ figure: 'axes', x: 91, y: 63, size: 12 },
	{ figure: 'cube', x: 12, y: 85, size: 10 },
	{ figure: 'sphere', x: 52, y: 82, size: 12 },
	{ figure: 'cylinder', x: 9, y: 32, size: 8 },
	{ figure: 'octahedron', x: 31, y: 91, size: 8 },
	{ figure: 'prism', x: 77, y: 83, size: 10 },
] as const

export function OnboardingSplash({ onStart }: { onStart(): void }) {
	const title = useRef<HTMLHeadingElement>(null)
	return <DialogContent className="app-ui onboarding-screen" showCloseButton={false} initialFocus={title}>
		<div className="onboarding-figures" aria-hidden="true">
			{positions.map(({ figure, x, y, size }, index) => (
				<svg key={index} viewBox="0 0 120 120" focusable="false" style={{
					left: x + '%', top: y + '%', width: `clamp(64px, ${size}vw, min(22vh, 208px))`,
					animationDelay: -index * 1.7 + 's', animationDuration: (7 + index % 4) + 's',
				}}>{figures[figure]}</svg>
			))}
		</div>
		<div className="onboarding-brand">
			<DialogTitle tabIndex={-1} ref={title}>Socratica</DialogTitle>
			<p className="onboarding-credit">powered by tldraw</p>
		</div>
		<Button className="onboarding-start" onClick={onStart}>Get started</Button>
	</DialogContent>
}
