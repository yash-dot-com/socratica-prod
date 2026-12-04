import type { JSONContent } from '@tiptap/core'
import { baseTextSize, textSizePercent } from '../shapes/boardTextSizing'
import { useEffect, useReducer, type ReactNode } from 'react'
import {
	DefaultSizeStyle, getDisplayValues, type TextShapeUtil, type NoteShapeUtil, type GeoShapeUtil,
	type TLGeoShape, type TLNoteShape, type TLTextShape,
	type TLDefaultFontStyle, type TLDefaultTextAlignStyle, useEditor, useValue,
} from 'tldraw'

type TextShape = TLTextShape | TLNoteShape | TLGeoShape
type Mark = 'bold' | 'italic'

function textNodes(nodes: JSONContent[]): JSONContent[] {
	return nodes.flatMap(node => node.type === 'text' ? [node] : textNodes(node.content ?? []))
}

function setMark(nodes: JSONContent[], mark: Mark, enabled: boolean): JSONContent[] {
	return nodes.map(node => {
		if (node.type === 'text') {
			const marks = (node.marks ?? []).filter(item => item.type !== mark)
			if (enabled) marks.push({ type: mark })
			return { ...node, marks }
		}
		return node.content ? { ...node, content: setMark(node.content, mark, enabled) } : node
	})
}

export function BoardTextFormatting({ children }: { children?: ReactNode }) {
	const editor = useEditor()
	const shape = useValue('editable text selection', () => {
		const editing = editor.getEditingShape()
		const target = editing ?? editor.getOnlySelectedShape()
		if (!target || editor.isShapeOrAncestorLocked(target)) return null
		if (target.type === 'text' || target.type === 'note') return target
		if (target.type === 'geo' && (editing || target.meta.annotation || editor.getShapeUtil(target).getText(target))) return target
		return null
	}, [editor])
	return shape && <TextControls shape={shape}>{children}</TextControls>
}

function TextControls({ shape, children }: { shape: TextShape; children?: ReactNode }) {
	const editor = useEditor()
	const richEditor = useValue('active text editor', () =>
		editor.getEditingShapeId() === shape.id ? editor.getRichTextEditor() : null, [editor, shape.id])
	const [, refresh] = useReducer(value => value + 1, 0)
	useEffect(() => {
		richEditor?.on('transaction', refresh)
		return () => { richEditor?.off('transaction', refresh) }
	}, [richEditor])

	const content = shape.props.richText.content as JSONContent[]
	const leaves = textNodes(content)
	const sizes = DefaultSizeStyle.values
	const fontSize = useValue('selected font size in pixels', () => {
		if (shape.type === 'text') return getDisplayValues(editor.getShapeUtil<TextShapeUtil>('text'), shape).fontSize
		if (shape.type === 'note') return getDisplayValues(editor.getShapeUtil<NoteShapeUtil>('note'), shape).labelFontSize
		return getDisplayValues(editor.getShapeUtil<GeoShapeUtil>('geo'), shape).labelFontSize
	}, [editor, shape])
	const percent = Math.round(100 * fontSize / baseTextSize(editor.getCurrentTheme()))
	const smaller = sizes.filter(size => textSizePercent[size] < percent).at(-1)
	const larger = sizes.find(size => textSizePercent[size] > percent)
	function setSize(size: typeof sizes[number]) {
		editor.markHistoryStoppingPoint('resize text')
		const meta = { ...shape.meta, percentageTextSize: true }
		// A legacy preset can have the same size key but different font metrics.
		// Remeasure its label when switching to percentages for the first time.
		if (!shape.meta.percentageTextSize && size === shape.props.size && shape.type !== 'text') {
			const next = { ...shape, meta }
			const measured = next.type === 'note'
				? editor.getShapeUtil<NoteShapeUtil>('note').onBeforeCreate(next)
				: editor.getShapeUtil<GeoShapeUtil>('geo').onBeforeCreate(next)
			editor.updateShape(measured ?? next)
		} else editor.updateShape({ id: shape.id, type: shape.type, meta, props: { size } })
	}
	const align = shape.type === 'text' ? shape.props.textAlign : shape.props.align.replace('-legacy', '')

	function update(props: Partial<TextShape['props']>) {
		editor.markHistoryStoppingPoint('format text')
		editor.updateShape({ id: shape.id, type: shape.type, props })
	}

	return <div className="board-text-formatting" role="group" aria-label="Text formatting">
		<div className="board-font-size" role="group" aria-label="Text size">
			<button type="button" aria-label="Decrease text size" title="Decrease text size" disabled={!smaller}
				onPointerDown={event => event.preventDefault()} onClick={() => smaller && setSize(smaller)}>−</button>
			<select aria-label="Text size percentage" title={`Font size: ${fontSize} px`} value={percent} onChange={event => {
				const size = sizes.find(key => textSizePercent[key] === Number(event.target.value))
				if (size) setSize(size)
			}}>
				{!sizes.some(size => textSizePercent[size] === percent) && <option value={percent} disabled>{percent}%</option>}
				{sizes.map(size => <option key={size} value={textSizePercent[size]}>{textSizePercent[size]}%</option>)}
			</select>
			<button type="button" aria-label="Increase text size" title="Increase text size" disabled={!larger}
				onPointerDown={event => event.preventDefault()} onClick={() => larger && setSize(larger)}>+</button>
		</div>
		<select aria-label="Font family" title="Font family" value={shape.props.font} onChange={event => update({ font: event.target.value as TLDefaultFontStyle })}>
			<option value="draw">Handwritten</option><option value="sans">Sans serif</option>
			<option value="serif">Serif</option><option value="mono">Mono</option>
		</select>
		{(['bold', 'italic'] as const).map(mark => {
			const label = mark === 'bold' ? 'Bold' : 'Italic'
			const active = richEditor ? richEditor.isActive(mark) : leaves.length > 0 && leaves.every(node => node.marks?.some(m => m.type === mark))
			return <button key={mark} type="button" aria-label={label} title={label} aria-pressed={active} disabled={!richEditor && !leaves.length}
				onPointerDown={event => event.preventDefault()} onClick={() => {
					if (richEditor) richEditor.chain().focus().toggleMark(mark).run()
					else update({ richText: { ...shape.props.richText, content: setMark(content, mark, !active) } })
				}}>{mark === 'bold' ? <strong>B</strong> : <em>I</em>}</button>
		})}
		<select aria-label="Text alignment" title="Text alignment" value={align} onChange={event => {
			const value = event.target.value as TLDefaultTextAlignStyle
			update(shape.type === 'text' ? { textAlign: value } : { align: value })
		}}>
			<option value="start">Left</option><option value="middle">Center</option><option value="end">Right</option>
		</select>
		{children}
	</div>
}
