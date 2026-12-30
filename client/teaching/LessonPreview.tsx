import { memo } from 'react'
import { useEditor, useValue, type TLGeoShape } from 'tldraw'
import type { FocusedShape } from '../../shared/format/FocusedShape'
import type { TldrawAgent } from '../agent/TldrawAgent'
import { convertPartialFocusedShapeToTldrawShape, FOCUSED_TO_GEO_TYPES } from '../../shared/format/convertFocusedShapeToTldrawShape'
import { getDefaultShape } from '../actions/CreateActionUtil'
import { AgentHelpers } from '../AgentHelpers'
import { useAgents } from '../agent/TldrawAgentAppProvider'

// Native, read-only geometry in the canvas camera layer. The normal lesson
// player alone owns saved shapes, undo, bindings, narration and verification.
export function LessonPreview() {
	const editor = useEditor()
	const [agent] = useAgents()
	const first = useValue('first automatic diagram', () => {
		const request = agent?.requests.getActiveRequest()
		if (!request || request.planLesson || request.lessonReview) return null
		const draft = agent.teaching.getDraft()
		if (draft?.status !== 'preparing' || draft.waitForStart) return null
		// Occupied pages require the full plan for collision-free placement.
		if (editor.getCurrentPageShapeIds().size) return null
		const operation = draft.steps[0]?.operations[0]
		return operation?.type === 'draw' ? operation.shapes : agent.teaching.getPreviewShapes()
	}, [agent, editor])
	if (!first?.length) return null

	const ids = new Set<string>()
	return first.map(raw => {
		if (!Object.hasOwn(FOCUSED_TO_GEO_TYPES, raw._type) || ids.has(raw.shapeId)) return null
		ids.add(raw.shapeId)
		return <PreviewShape key={raw.shapeId} agent={agent} raw={raw} />
	})
}

// Adding a shape should not reconvert and redraw every earlier label.
const PreviewShape = memo(function PreviewShape({ agent, raw }: { agent: TldrawAgent; raw: FocusedShape }) {
	const editor = useEditor()
	const helpers = new AgentHelpers(agent)
	const { shape } = convertPartialFocusedShapeToTldrawShape(editor, helpers.removeOffsetFromShapePartial(raw), {
		defaultShape: getDefaultShape(raw._type, true), complete: true,
	})
	if (shape?.type !== 'geo' || shape.props.w <= 0 || shape.props.h <= 0) return null
	return <GeoPreview shape={shape} />
})

function GeoPreview({ shape }: { shape: TLGeoShape }) {
	const editor = useEditor()
	return <div className="tl-shape" data-lesson-preview="" aria-hidden="true" style={{
		transform: `translate(${shape.x}px, ${shape.y}px)`, width: shape.props.w, height: shape.props.h,
		pointerEvents: 'none',
	}} inert>
		{editor.getShapeUtil(shape).component(shape)}
	</div>
}
