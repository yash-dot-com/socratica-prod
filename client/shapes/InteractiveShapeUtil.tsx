import { BaseBoxShapeUtil, HTMLContainer, T, useValue, type Editor } from 'tldraw'
import { DEFAULT_GRAPH, InteractiveConfigSchema, LAB_HEIGHT, LAB_WIDTH, type InteractiveConfig, type InteractiveShape } from '../../shared/types/InteractiveShape'
import { GraphLab, GraphPlot } from '../labs/GraphLab'
import { MotionDiagram, MotionLab } from '../labs/MotionLab'

const configValidator = new T.Validator<InteractiveConfig>((value) => {
	InteractiveConfigSchema.parse(value)
	return value as InteractiveConfig
})

export class InteractiveShapeUtil extends BaseBoxShapeUtil<InteractiveShape> {
	static override type = 'interactive' as const
	static override props = { w: T.positiveNumber, h: T.positiveNumber, title: T.string, config: configValidator }

	override getDefaultProps(): InteractiveShape['props'] {
		return { w: LAB_WIDTH, h: LAB_HEIGHT, title: 'Live graph', config: DEFAULT_GRAPH }
	}
	override canResize() { return false }
	override getText(shape: InteractiveShape) {
		const { title, config } = shape.props
		return config.kind === 'graph' ? `${title}: ${config.expressions.join(', ')}` : title
	}
	override component(shape: InteractiveShape) { return <InteractiveView shape={shape} editor={this.editor} /> }
	override getIndicatorPath(shape: InteractiveShape) {
		const path = new Path2D()
		path.roundRect(0, 0, shape.props.w, shape.props.h, 15)
		return path
	}
	override toSvg(shape: InteractiveShape) {
		const { config, title, w, h } = shape.props
		return <svg width={w} height={h}>
			<rect width={w} height={h} rx={14} fill="#fff" stroke="#ddd4e9" />
			<text x={16} y={33} fill="#26223b" fontSize={19} fontWeight={650} fontFamily="system-ui">{title}</text>
			<g transform="translate(14 53)">{config.kind === 'graph' ? <GraphPlot config={config} /> : <MotionDiagram config={config} />}</g>
			{config.kind === 'graph' ? config.expressions.map((expression, index) => <text key={index} x={16} y={303 + index * 23}
				fontSize={14} fill="#625a73" fontFamily="monospace">{expression.slice(0, 52)}</text>)
				: <text x={16} y={303} fill="#625a73" fontSize={14} fontFamily="system-ui">Gravity: {config.gravity} m/s²</text>}
		</svg>
	}
}

function InteractiveView({ shape, editor }: { shape: InteractiveShape; editor: Editor }) {
	const { config, title, w, h } = shape.props
	const readOnly = useValue('interactive canvas read only', () => editor.getInstanceState().isReadonly || shape.isLocked, [editor, shape.isLocked])
	const update = (next: InteractiveConfig) => {
		if (readOnly || !InteractiveConfigSchema.safeParse(next).success) return
		const current = editor.getShape<InteractiveShape>(shape.id)
		if (!current || JSON.stringify(current.props.config) === JSON.stringify(next)) return
		editor.markHistoryStoppingPoint('Change interactive diagram')
		editor.updateShape<InteractiveShape>({
			id: shape.id, type: 'interactive', props: { config: next },
		})
	}
	return <HTMLContainer className="app-ui" style={{ width: w, height: h }}>
		<div className="canvas-lab" aria-label={title}>
			<header className="lab-heading"><strong>{title}</strong><span>{config.kind === 'graph' ? 'Live graph' : 'Motion'}</span></header>
			<div className="lab-content" inert={readOnly}
				onPointerDown={(event) => { if ((event.target as HTMLElement).closest('.lab-controls')) event.stopPropagation() }}
				onWheel={(event) => { if ((event.target as HTMLElement).closest('.lab-controls')) event.stopPropagation() }}
				onKeyDown={(event) => { if (event.target instanceof HTMLInputElement || event.target instanceof HTMLButtonElement) event.stopPropagation() }}>
				{config.kind === 'graph' ? <GraphLab config={config} onSave={update} />
					: <MotionLab key={config.kind} config={config} onSave={update} />}
			</div>
		</div>
	</HTMLContainer>
}
