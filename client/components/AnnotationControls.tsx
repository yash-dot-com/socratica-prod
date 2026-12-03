import { useEffect, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
	Cancel01Icon, Tick02Icon, Copy01Icon, Delete02Icon,
	Mic01Icon, ScanIcon, SentIcon, SlidersHorizontalIcon, ViewIcon, ViewOffIcon,
} from '@hugeicons/core-free-icons'
import { toRichText, useEditor, useReadonly, useTldrawUiOrientation, useValue, type TLGeoShape, type TLShapeId } from 'tldraw'
import { annotationInput, deleteSelectedAnnotation, finishAnnotationEdit, pageAnnotations, pointComment } from '../tools/annotations'
import { BoardTextFormatting } from './BoardTextFormatting'
import { BoardToolbarGrip } from './BoardToolbarGrip'
import { navigateDrawingTools } from './BoardToolbarSurface'
import type { ContextItem } from '../../shared/types/ContextItem'
import type { AnnotationSender } from './ChatPanel'

type SpeechInput = {
	start(): void
	stop(): void
	abort(): void
	onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
	onerror: (() => void) | null
	onend: (() => void) | null
}

function AnnotationEditor({ shape, number, text, onClose }: {
	shape: TLGeoShape; number: number; text: string; onClose(): void
}) {
	const editor = useEditor()
	const [draft, setDraft] = useState(text)
	const [options, setOptions] = useState(false)
	const [listening, setListening] = useState(false)
	const [error, setError] = useState('')
	const recorder = useRef<SpeechInput | null>(null)
	const input = useRef<HTMLInputElement>(null)
	const speechWindow = editor.getContainer().ownerDocument.defaultView as Window & {
		SpeechRecognition?: new () => SpeechInput; webkitSpeechRecognition?: new () => SpeechInput
	}
	const Speech = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition
	useEffect(() => {
		const pending = annotationInput.get(editor)
		if (pending?.id === shape.id && pending.focusInput) {
			annotationInput.set(editor, { id: shape.id, focusInput: false })
			input.current?.focus({ preventScroll: true })
		}
		return () => {
			const speech = recorder.current
			if (speech) { speech.onend = speech.onerror = speech.onresult = null; speech.abort() }
		}
	}, [editor, shape.id])

	function dictate() {
		if (recorder.current) { recorder.current.stop(); return }
		if (!Speech) return
		const speech = new Speech()
		speech.onresult = event => {
			const spoken = Array.from(event.results, item => item[0].transcript).join(' ').trim()
			if (spoken) setDraft(value => [value.trim(), spoken].filter(Boolean).join(' '))
		}
		speech.onend = () => { recorder.current = null; setListening(false) }
		speech.onerror = () => setError('Dictation unavailable. Type your annotation here.')
		recorder.current = speech
		setError('')
		try { speech.start(); setListening(true) } catch { speech.onend(); speech.onerror() }
	}

	return <div className="annotation-editor" onKeyDown={event => {
		event.stopPropagation()
		if (event.key === 'Escape') { event.preventDefault(); onClose() }
	}}>
		<form aria-label={`Edit annotation ${number}`} onSubmit={event => {
			event.preventDefault()
			if (draft.trim() !== text) {
				editor.markHistoryStoppingPoint('edit annotation')
				editor.updateShape({ id: shape.id, type: 'geo', props: { richText: toRichText(draft.trim()) } })
			}
			onClose()
		}}>
			<button type="button" title="Annotation formatting" aria-label="Annotation formatting" aria-expanded={options} onClick={() => setOptions(!options)}><HugeiconsIcon icon={SlidersHorizontalIcon}/></button>
			<input ref={input} aria-label="Annotation text" placeholder="Add an annotation…" value={draft} onChange={e => setDraft(e.target.value)}/>
			<button type="button" aria-label="Dictate annotation" title={Speech ? 'Dictate annotation' : 'Dictation unavailable in this browser'} disabled={!Speech} aria-pressed={listening} onClick={dictate}><HugeiconsIcon icon={Mic01Icon}/></button>
			<button className="annotation-confirm" type="submit" title="Save annotation" aria-label="Save annotation"><HugeiconsIcon icon={Tick02Icon}/></button>
		</form>
		{options && <BoardTextFormatting/>}
		{error && <span className="annotation-error" role="status">{error}</span>}
	</div>
}

export function AnnotationPins() {
	const editor = useEditor()
	const readonly = useReadonly()
	const opened = useValue('open annotation', () => annotationInput.get(editor)?.id, [editor])
	const annotations = useValue('numbered annotations', () => pageAnnotations(editor).filter(item => !item.shape.meta.annotationPoint), [editor])
	const state = useValue('annotation pin positions', () => {
		if (editor.getInstanceState().meta.annotationsHidden) return null
		const view = editor.getViewportScreenBounds()
		const visible = editor.getViewportPageBounds()
		const pins = annotations.flatMap(item => {
			const bounds = editor.getShapePageBounds(item.shape)
			if (!bounds || !visible.collides(bounds) || editor.isShapeHidden(item.shape)) return []
			const top = editor.pageToViewport({ x: bounds.x, y: bounds.y })
			const end = editor.pageToViewport({ x: bounds.maxX, y: bounds.maxY })
			return [{ ...item, x: top.x, y: top.y, w: end.x - top.x, h: end.y - top.y }]
		})
		return { pins, width: view.w, height: view.h, selected: editor.getOnlySelectedShapeId(), editing: editor.getEditingShapeId(), tool: editor.getCurrentToolId() }
	}, [annotations, editor])
	if (!state) return null
	return <>{state.pins.map(({ shape, number, text, x, y, w, h }) => {
		const selected = state.selected === shape.id
		const editable = !readonly && !editor.isShapeOrAncestorLocked(shape)
		const open = selected && editable && !state.editing && opened === shape.id && (state.tool === 'annotation' || state.tool === 'select')
		const pinX = x + Math.max(0, w - (open ? w / 2 + 14 : 46))
		const pinY = y - 25
		const width = Math.min(296, state.width - 16)
		return <div key={shape.id} className="annotation-overlay" data-selected={selected}>
			{selected && state.tool === 'annotation' && <div className="annotation-outline" style={{ left:x, top:y, width:w, height:h }} aria-hidden="true"><i/><i/><i/><i/></div>}
			<button className="annotation-pin" aria-label={`Annotation ${number}`} aria-expanded={open} title={text || `Annotation ${number}`} style={{left:pinX, top:pinY}} onClick={event => {
				if (state.tool !== 'annotation') editor.setCurrentTool('select')
				editor.select(shape.id)
				annotationInput.set(editor, open ? null : { id: shape.id, focusInput: event.detail === 0 })
				editor.getContainer().focus({ preventScroll: true })
			}}>{number}</button>
			{open && <div className="annotation-editor-anchor" style={{ width, left:Math.max(8, Math.min(pinX + 24, state.width - width - 8)), top:Math.max(8, Math.min(pinY - 8, state.height - 52)) }}>
				<AnnotationEditor shape={shape} number={number} text={text} onClose={() => finishAnnotationEdit(editor)}/>
			</div>}
		</div>
	})}</>
}

export function AnnotationBar({ onSend }: { onSend: AnnotationSender }) {
	const editor = useEditor()
	const { orientation } = useTldrawUiOrientation()
	const annotations = useValue('page annotations', () => pageAnnotations(editor), [editor])
	const selected = useValue('selected annotation id', () => editor.getOnlySelectedShapeId(), [editor])
	const hidden = useValue('annotations hidden', () => !!editor.getInstanceState().meta.annotationsHidden, [editor])
	const editing = useValue('editing annotation', () => !!pointComment.get(editor) ||
		annotationInput.get(editor)?.id === editor.getOnlySelectedShapeId(), [editor])
	const [copyStatus, setCopyStatus] = useState('')
	const current = annotations.find(item => item.shape.id === selected)
	const message = annotations.filter(item => item.text).map(item => `${item.number}. ${item.text}`).join('\n')
	function visibility(value: boolean) {
		editor.updateInstanceState({ meta: { ...editor.getInstanceState().meta, annotationsHidden: value } })
	}
	function dismissEditor() {
		pointComment.set(editor, null)
		annotationInput.set(editor, null)
	}
	function close() { dismissEditor(); visibility(false); editor.setCurrentTool('select'); editor.selectNone() }
	function send() {
		const sent: TLShapeId[] = []
		const lines: string[] = []
		const locations: ContextItem[] = []
		for (const { shape, text, number } of annotations) {
			const bounds = editor.getShapePageBounds(shape)
			if (!text || !bounds) continue
			sent.push(shape.id)
			lines.push(`${number}. ${text}`)
			if (shape.meta.annotationPoint) locations.push({ type: 'point', source: 'user', point: { x: bounds.x, y: bounds.y } })
			else locations.push({ type: 'area', source: 'user', bounds: bounds.toJson() })
		}
		if (!sent.length || !onSend(lines.join('\n'), locations)) return
		editor.markHistoryStoppingPoint('remove sent annotations')
		editor.run(() => editor.deleteShapes(sent), { ignoreShapeLock: true })
		close()
	}
	return <div className="annotation-bar" role="toolbar" aria-label={'Annotation actions, ' + annotations.length + (annotations.length === 1 ? ' annotation' : ' annotations')}
		aria-orientation={orientation} onKeyDown={event => navigateDrawingTools(event, orientation)}>
		<BoardToolbarGrip label="Move annotation toolbar"/>
		<button title="Mark another point or region" aria-label="Mark another point or region" onClick={() => { dismissEditor(); visibility(false); editor.selectNone(); editor.setCurrentTool('annotation') }}><HugeiconsIcon icon={ScanIcon}/></button>
		<button title={hidden ? 'Show annotations' : 'Hide annotations'} aria-label={hidden ? 'Show annotations' : 'Hide annotations'} aria-pressed={hidden} onClick={() => { dismissEditor(); editor.setCurrentTool('annotation'); editor.selectNone(); visibility(!hidden) }}><HugeiconsIcon icon={hidden ? ViewIcon : ViewOffIcon}/></button>
		<button title="Copy annotations" aria-label="Copy annotations" disabled={!message} onClick={async () => {
			try { await navigator.clipboard.writeText(message); setCopyStatus('Annotations copied') } catch { setCopyStatus('Copy unavailable') }
		}}><HugeiconsIcon icon={Copy01Icon}/></button>
		<button title="Delete selected annotation (Delete)" aria-label="Delete selected annotation" disabled={!current || editor.isShapeOrAncestorLocked(current.shape)}
			onClick={() => deleteSelectedAnnotation(editor)}><HugeiconsIcon icon={Delete02Icon}/></button>
		<button className="annotation-send" aria-label="Send annotations" title={editing ? 'Save your annotation first' : 'Send annotations to chat'} disabled={!message || editing} onClick={send}><HugeiconsIcon icon={SentIcon} aria-hidden="true"/></button>
		<button title="Close annotation mode" aria-label="Close annotation mode" onClick={close}><HugeiconsIcon icon={Cancel01Icon}/></button>
		<span className="sr-only" role="status">{copyStatus}</span>
	</div>
}
