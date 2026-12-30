import { useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { ZoomInIcon } from '@hugeicons/core-free-icons'
import { PreviewModal } from './PreviewModal'

const examples = [
	['windmill-proof', 'Euclid’s windmill proof', 'A right triangle with squares on its sides and two quarter-turns that show why their areas match.'],
	['raft', 'Raft consensus', 'A timeline of messages between servers in a Raft cluster.'],
	['ferrari', 'A Formula 1 car in three views', 'Front, side and rear drawings of the number 16 Ferrari.'],
	['linux-filesystem', 'The Linux filesystem', 'A Linux directory tree alongside its lesson outline.'],
	['convex-lens', 'Convex lens ray diagram', 'Light rays passing through a convex lens to form an image.'],
	['red-black-tree', 'Red–black tree insertion', 'Six tree diagrams show where each value goes and when nodes rotate or change color.'],
	['aws-vpc', 'Inside an AWS VPC', 'Two colored paths trace website requests and app updates through public and private subnets.'],
	['plate-tectonics', 'How tectonic plates move', 'A map of the Andes and a cross section of the Nazca Plate sinking beneath South America.'],
	['resistor-network', 'A series-parallel circuit', 'An 18-resistor network with labeled junctions and a 24-volt battery.'],
	['planet-formation', 'How planets form', 'Four drawings follow a cloud of gas and dust as it becomes a planetary system.'],
	['intel-8080', 'Intel 8080 architecture', 'A block diagram connects the registers, arithmetic logic unit and buses of the 8080 CPU.'],
	['singularity', 'Inside a collapsing star', 'Three stages show stellar collapse, the event horizon and the predicted singularity.'],
	['planet-sizes', 'The planets to scale', 'All eight planets compared by diameter, with a magnified view of the rocky planets.'],
] as const

export function WhiteboardExamples() {
	const [expanded, setExpanded] = useState(false)
	const [selected, setSelected] = useState<number | null>(null)
	const dialog = useRef<HTMLDialogElement>(null)
	const example = selected === null ? null : examples[selected]
	const fullSize = example ? new URL(`./examples/${example[0]}.png`, import.meta.url).href : undefined

	function advance(offset: number) {
		setSelected(index => index === null ? null : (index + offset + examples.length) % examples.length)
	}

	return (
		<section className="container section examples" id="examples" aria-labelledby="examples-title">
			<div className="gallery-heading">
				<h2 id="examples-title">Whiteboard examples</h2>
				<button className="action secondary" aria-controls="example-grid" aria-expanded={expanded}
					onClick={() => setExpanded(!expanded)}>
					{expanded ? 'Show fewer examples' : `Show all ${examples.length} examples`}
				</button>
			</div>
			<div className="example-grid" id="example-grid">
				{(expanded ? examples : examples.slice(0, 3)).map(([slug, title, description], index) => (
					<button key={slug} className="example-card" aria-label={`View ${title}`} aria-haspopup="dialog"
						onClick={() => {
							setSelected(index)
							dialog.current?.showModal()
						}}>
						<img src={new URL(`./examples/${slug}.jpg`, import.meta.url).href} alt={description} loading="lazy" decoding="async" />
						<span>{title}<HugeiconsIcon icon={ZoomInIcon} size={16} aria-hidden="true" /></span>
					</button>
				))}
			</div>

			<PreviewModal dialog={dialog} label="Whiteboard gallery" image onClose={() => setSelected(null)}
				onKeyDown={event => {
					if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
						event.preventDefault()
						advance(event.key === 'ArrowLeft' ? -1 : 1)
					}
				}}
				controls={<>
					<button className="lesson-tool" aria-label="Previous example" onClick={() => advance(-1)}>←</button>
					<span aria-live="polite" aria-atomic="true" className="example-caption">
						{example && selected !== null && `${selected + 1} / ${examples.length} · ${example[1]}`}
					</span>
					<button className="lesson-tool" aria-label="Next example" onClick={() => advance(1)}>→</button>
				</>}>
				{example && <img key={example[0]} src={fullSize} alt={example[2]} />}
			</PreviewModal>
		</section>
	)
}
