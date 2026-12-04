import { BaseBoxShapeUtil, HTMLContainer, resizeBox, T, useValue, type Editor, type SvgExportContext, type TLResizeInfo } from 'tldraw'
import { DEFAULT_GRAPH, InteractiveConfigSchema, LAB_HEIGHT, LAB_WIDTH, type InteractiveConfig, type InteractiveShape } from '../../shared/types/InteractiveShape'
import { GraphLab, GraphPlot } from '../labs/GraphLab'
import { MotionDiagram, MotionLab } from '../labs/MotionLab'
import { SphereFigure, SphereSliceLab } from '../labs/SphereSliceLab'
import { labPalettes } from '../labs/palette'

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
	override canResize(shape: InteractiveShape) { return shape.props.config.kind !== 'graph' }
	override onResize(shape: InteractiveShape, info: TLResizeInfo<InteractiveShape>): InteractiveShape {
		return resizeBox(shape, info, { minWidth: 320, minHeight: 320 })
	}
	override getText(shape: InteractiveShape) {
		const { title, config } = shape.props
		return config.kind === 'graph' ? `${title}: ${config.expressions.join(', ')}` : title
	}
	override component(shape: InteractiveShape) { return <InteractiveView shape={shape} editor={this.editor} /> }
	override getIndicatorPath(shape: InteractiveShape) {
		const path = new Path2D()
		path.roundRect(0, 0, shape.props.w, shape.props.h, shape.props.config.kind === 'graph' ? 15 : 4)
		return path
	}
	override toSvg(shape: InteractiveShape, { colorMode }: SvgExportContext) {
		const { config, title, w, h } = shape.props
		const colors = labPalettes[colorMode]
		if (config.kind === 'sphere-slice') {
			return <svg width={w} height={h} viewBox="0 0 496 398">
				<text x={16} y={32} fill={colors.title} fontFamily="Georgia, serif" fontSize="22">{title}</text>
				<svg x={10} y={45} width={280} height={280} viewBox="0 0 224 222"><SphereFigure height={config.height} colorMode={colorMode}/></svg>
				<text x={288} y={160} fill={colors.detail} fontFamily="Georgia, serif" fontSize="20">A = π(r² − h²)</text>
				<text x={288} y={194} fill={colors.detail} fontFamily="Georgia, serif" fontSize="16">h = {config.height.toFixed(2)} r</text>
			</svg>
		}
		if (config.kind !== 'graph') {
			const scale = Math.min(w / 496, (h - 82) / 224)
			return <svg width={w} height={h}>
				<text x={16} y={31} fill={colors.title} fontSize={21} fontWeight={650} fontFamily="tldraw_draw, system-ui">{title}</text>
				<g transform={`translate(${(w - 468 * scale) / 2} 40) scale(${scale})`}><MotionDiagram config={config} colorMode={colorMode} /></g>
				<text x={16} y={h - 22} fill={colors.detail} fontSize={14} fontFamily="system-ui">Gravity {config.gravity} m/s²</text>
			</svg>
		}
		return <svg width={w} height={h}>
			<rect width={w} height={h} rx={14} fill={colors.surface} stroke={colors.border} />
			<text x={16} y={33} fill={colors.title} fontSize={19} fontWeight={650} fontFamily="system-ui">{title}</text>
			<g transform="translate(14 53)"><GraphPlot config={config} colorMode={colorMode} /></g>
			{config.expressions.map((expression, index) => <text key={index} x={16} y={303 + index * 23}
				fontSize={14} fill={colors.detail} fontFamily="monospace">{expression.slice(0, 52)}</text>)}
		</svg>
	}
}

function InteractiveView({ shape, editor }: { shape: InteractiveShape; editor: Editor }) {
	const { config, title, w, h } = shape.props
	const readOnly = useValue('interactive canvas read only', () => editor.getInstanceState().isReadonly || shape.isLocked, [editor, shape.isLocked])
	const colorMode = useValue('interactive color mode', () => editor.getColorMode(), [editor])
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
		<div className={`canvas-lab${config.kind === 'graph' ? '' : config.kind === 'sphere-slice' ? ' canvas-lab-sphere' : ' canvas-lab-motion'}`} aria-label={title}>
			<header className="lab-heading"><strong>{title}</strong>{config.kind === 'graph' && <span>Live graph</span>}</header>
			<div className="lab-content" inert={readOnly}
				onPointerDown={(event) => { if ((event.target as HTMLElement).closest('.lab-controls')) event.stopPropagation() }}
				onWheel={(event) => { if ((event.target as HTMLElement).closest('.lab-controls')) event.stopPropagation() }}
				onKeyDown={(event) => { if (event.target instanceof Element && event.target.closest('.lab-controls')) event.stopPropagation() }}>
				{config.kind === 'graph' ? <GraphLab config={config} colorMode={colorMode} onSave={update} />
					: config.kind === 'sphere-slice' ? <SphereSliceLab config={config} colorMode={colorMode} onSave={update}/>
					: <MotionLab key={config.kind} config={config} colorMode={colorMode} onSave={update} />}
			</div>
		</div>
	</HTMLContainer>
}
