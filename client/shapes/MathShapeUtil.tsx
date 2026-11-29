import { useEffect, useRef, useState } from 'react'
import { BaseBoxShapeUtil, HTMLContainer, T, getColorValue, resizeBox, useValue,
	type Editor, type SvgExportContext, type TLResizeInfo } from 'tldraw'
import type { MathShape } from '../../shared/types/MathShape'
import { typesetMath, type TypesetMath } from '../math/typeset'
import { InteractiveShapeUtil } from './InteractiveShapeUtil'

export class MathShapeUtil extends BaseBoxShapeUtil<MathShape> {
	static override type = 'math' as const
	static override props = {
		latex: T.string, text: T.string, fontSize: T.number, color: T.string,
		w: T.number, h: T.number, autoSize: T.boolean,
	}
	override getDefaultProps(): MathShape['props'] {
		return { latex: 'x', text: 'x', fontSize: 28, color: 'black', w: 32, h: 40, autoSize: true }
	}
	override canEdit() { return true }
	override isAspectRatioLocked() { return true }
	override getText(shape: MathShape) { return `${shape.props.text}\nLaTeX: ${shape.props.latex}` }
	override component(shape: MathShape) { return <MathShapeView shape={shape} editor={this.editor} /> }
	override getIndicatorPath(shape: MathShape) {
		const path = new Path2D()
		path.rect(0, 0, shape.props.w, shape.props.h)
		return path
	}
	override onBeforeUpdate(previous: MathShape, next: MathShape) {
		if (previous.props.latex !== next.props.latex || previous.props.fontSize !== next.props.fontSize) {
			return { ...next, props: { ...next.props, autoSize: true } }
		}
		return
	}
	override onResize(shape: MathShape, info: TLResizeInfo<MathShape>) {
		const resized = resizeBox(shape, info)
		return { ...resized, props: { ...resized.props, autoSize: false } }
	}
	override async toSvg(shape: MathShape, context: SvgExportContext) {
		const math = await typesetMath(shape.props.latex, shape.props.fontSize, shape.props.text)
		const color = getColorValue(this.editor.getCurrentTheme().colors[context.colorMode], shape.props.color, 'solid')
		return <MathSvg math={math} width={shape.props.w} height={shape.props.h} color={color} />
	}
}

function MathSvg({ math, width, height, color }: { math: TypesetMath; width: number; height: number; color: string }) {
	return <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height}
		viewBox={`0 0 ${math.width} ${math.height}`} preserveAspectRatio="xMinYMin meet" style={{ color, display: 'block', overflow: 'hidden' }}>
		<g dangerouslySetInnerHTML={{ __html: math.svg }} />
	</svg>
}

function MathShapeView({ shape, editor }: { shape: MathShape; editor: Editor }) {
	const [render, setRender] = useState<{ key: string; math: TypesetMath } | null>(null)
	const [draft, setDraft] = useState(shape.props.latex)
	const cancelled = useRef(false)
	const input = useRef<HTMLTextAreaElement>(null)
	const editing = useValue('editing math source', () => editor.getEditingShapeId() === shape.id, [editor, shape.id])
	const color = useValue('math color', () => getColorValue(
		editor.getCurrentTheme().colors[editor.getColorMode()], shape.props.color, 'solid'
	), [editor, shape.props.color])
	const key = JSON.stringify([shape.props.latex, shape.props.fontSize, shape.props.text])
	useEffect(() => {
		let active = true
		void typesetMath(shape.props.latex, shape.props.fontSize, shape.props.text).then((math) => {
			if (!active || editor.isDisposed) return
			setRender({ key, math })
			const current = editor.getShape<MathShape>(shape.id)
			if (!current || current.props.latex !== shape.props.latex || !current.props.autoSize || editor.getInstanceState().isReadonly) return
			if (Math.abs(current.props.w - math.width) > 0.1 || Math.abs(current.props.h - math.height) > 0.1) {
				editor.run(() => editor.updateShape<MathShape>({ id: shape.id, type: 'math', props: { w: math.width, h: math.height } }), { history: 'ignore' })
			}
		})
		return () => { active = false }
	}, [editor, shape.id, shape.props.latex, shape.props.fontSize, shape.props.text, key])
	useEffect(() => {
		if (!editing) return
		cancelled.current = false
		setDraft(shape.props.latex)
		input.current?.focus()
		input.current?.select()
	}, [editing, shape.props.latex])

	function finish(save: boolean) {
		if (cancelled.current) return
		cancelled.current = true
		if (save && draft.trim() && editor.getShape(shape.id)) {
			editor.updateShape<MathShape>({ id: shape.id, type: 'math', props: { latex: draft.trim(), text: draft.trim(), autoSize: true } })
		}
		if (editor.getEditingShapeId() === shape.id) editor.setEditingShape(null)
	}
	const math = render?.key === key ? render.math : null
	return <HTMLContainer style={{ width: shape.props.w, height: shape.props.h }}>
		{editing ? <textarea ref={input} value={draft} maxLength={4096} aria-label="LaTeX source" className="math-shape-editor"
			onChange={(event) => setDraft(event.target.value)} onBlur={() => finish(true)}
			onPointerDown={(event) => event.stopPropagation()}
			onKeyDown={(event) => {
				event.stopPropagation()
				if (event.key === 'Escape') { event.preventDefault(); finish(false) }
				else if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); finish(true) }
			}} />
			: <div role="img" aria-label={shape.props.text || shape.props.latex} title={math?.error}
				style={{ width: '100%', height: '100%', color, pointerEvents: 'none', overflow: 'hidden' }}>
				{math ? <MathSvg math={math} width={shape.props.w} height={shape.props.h} color={color} />
					: <span style={{ fontSize: shape.props.fontSize, fontFamily: 'monospace', overflowWrap: 'anywhere' }}>{shape.props.latex}</span>}
			</div>}
	</HTMLContainer>
}

export const customShapeUtils = [MathShapeUtil, InteractiveShapeUtil]
