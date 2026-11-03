import type { Editor, TLShapeId } from 'tldraw'
import type { MathShape } from '../../shared/types/MathShape'
import { typesetMath } from './typeset'

/** Measure current source before snapshots or narration. Do not apply stale async results. */
export async function prepareMathShapes(editor: Editor, shapeIds: Iterable<TLShapeId>) {
	const shapes = [...shapeIds].map((id) => editor.getShape(id)).filter((shape): shape is MathShape => shape?.type === 'math')
	return Promise.all(shapes.map(async (shape) => ({ shape,
		math: await typesetMath(shape.props.latex, shape.props.fontSize, shape.props.text),
	})))
}
export function applyMathMeasurements(editor: Editor, prepared: Awaited<ReturnType<typeof prepareMathShapes>>) {
	for (const { shape, math } of prepared) {
		const current = editor.getShape<MathShape>(shape.id)
		if (!current || !current.props.autoSize || current.props.latex !== shape.props.latex || current.props.fontSize !== shape.props.fontSize) continue
		if (Math.abs(current.props.w - math.width) > 0.1 || Math.abs(current.props.h - math.height) > 0.1) {
			editor.updateShape<MathShape>({ id: shape.id, type: 'math', props: { w: math.width, h: math.height } })
		}
	}
}
