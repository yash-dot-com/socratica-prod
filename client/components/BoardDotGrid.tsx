import { type CSSProperties } from 'react'
import { type TLGridProps, useEditor } from 'tldraw'

export function BoardDotGrid({ x, y, z, size }: TLGridProps) {
	const { gridSteps } = useEditor().options
	// Panning moves a painted tile by less than one grid interval in either direction.
	// Only a zoom changes the dot spacing. Each tier fades in at its native board scale.
	return <div className="tl-grid board-dot-grid" aria-hidden="true">
		{gridSteps.map(({ min, mid, step }) => {
			if (z <= min) return null
			const spacing = size * step * z
			return <div key={step} className="tl-grid-dot board-dot-tile" style={{
				'--dot-step': spacing + 'px',
				opacity: Math.min(1, (z - min) / (mid - min)),
				transform: 'translate3d(' + (x * z % spacing) + 'px,' + (y * z % spacing) + 'px,0)',
			} as CSSProperties}/>
		})}
	</div>
}
