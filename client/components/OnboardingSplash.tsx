import { useRef } from 'react'
import { Button } from './ui/button'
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
	octahedron: <>
		<path d="M60 15L105 58L60 105L15 62Z M15 62L68 71L105 58 M60 15L68 71L60 105" />
	</>,
	prism: <>
		<path className="hidden-edge" d="M77.9 15.7L51.4 59.7L104.4 73.7 M51.4 59.7L15.6 80.5" />
		<path d="M15.6 80.5L42.1 36.4L77.9 15.7L104.4 73.7L68.6 94.4Z M42.1 36.4L68.6 94.4" />
	</>,
	pyramid: <>
		<path className="hidden-edge" d="M15.6 84L51.4 63.3L104.4 77.2 M51.4 63.3L60 17.3" />
		<path d="M60 17.3L104.4 77.2L68.6 98L15.6 84Z M60 17.3L68.6 98" />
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
	frustum: <>
		<path className="hidden-edge" d="M55.7 26.4L51.4 63.3L15.6 84 M51.4 63.3L104.4 77.2" />
		<path d="M55.7 26.4L82.2 33.4L104.4 77.2L68.6 98L15.6 84L37.8 36.8Z M37.8 36.8L64.3 43.8L82.2 33.4 M64.3 43.8L68.6 98" />
	</>,
	hemisphere: <>
		<path className="hidden-edge" d="M15 73A45 17.6 0 0 1 105 73" />
		<path d="M15 73A45 45 0 0 1 105 73A45 17.6 0 0 1 15 73Z" />
	</>,
	ring: <>
		<ellipse cx="60" cy="53" rx="44" ry="20" />
		<ellipse cx="60" cy="53" rx="24" ry="11" />
		<path d="M16 53V58A44 20 0 0 0 104 58V53 M36.6 55.5A24 11 0 0 1 83.4 55.5" />
	</>,
	tetrahedron: <>
		<path className="hidden-edge" d="M16 77L102 66" />
		<path d="M53 16L102 66L70 99L16 77Z M53 16L70 99" />
	</>,
	axes: <>
		<path d="M59 63V17m-3.5 7L59 17l3.5 7 M59 63l43 11.3m-6-5.2 6 5.2-7.7 1.4 M59 63L30 79.8l4.3-6.5 M30 79.8l7.8-.5" />
		<g className="axis-letters"><text x="56" y="12">z</text><text x="106" y="80">x</text><text x="20" y="89">y</text></g>
	</>,
}

const positions = [
	{ figure: 'frustum', x: 89, y: 64, size: 8, tilt: -17 },
	{ figure: 'cone', x: 25, y: 11, size: 13, tilt: 9 },
	{ figure: 'sphere', x: 59, y: 12, size: 9, tilt: 18 },
	{ figure: 'cube', x: 88, y: 10, size: 12, tilt: -12 },
	{ figure: 'cylinder', x: 10, y: 34, size: 11, tilt: 27 },
	{ figure: 'pyramid', x: 89, y: 36, size: 8, tilt: -21 },
	{ figure: 'axes', x: 39, y: 29, size: 8, tilt: -6 },
	{ figure: 'octahedron', x: 36, y: 89, size: 8, tilt: -5 },
	{ figure: 'hemisphere', x: 56, y: 72, size: 9, tilt: -15 },
	{ figure: 'prism', x: 76, y: 85, size: 13, tilt: 11 },
	{ figure: 'ring', x: 10, y: 85, size: 8, tilt: -24 },
	{ figure: 'tetrahedron', x: 23, y: 65, size: 6, tilt: 10 },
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
		</div>
		<Button className="onboarding-start" onClick={onStart}>Get started</Button>
	</DialogContent>
}
