import { useEffect, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Delete02Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useEditor, useReadonly, useValue, type TLShapeId } from 'tldraw'
import { finishAnnotationEdit, pageAnnotations, pointComment } from '../tools/annotations'

export function PointComments() {
	const editor = useEditor()
	const readonly = useReadonly()
	const layer = useRef<HTMLDivElement>(null)
	const active = useValue('open point comment', () => pointComment.get(editor), [editor])
	const pins = useValue('point comment anchors', () => {
		if (editor.getInstanceState().meta.annotationsHidden) return []
		const pageId = editor.getCurrentPageId()
		const annotations = pageAnnotations(editor)
		const records = annotations.flatMap(({ shape, text, number }) => {
			if (!shape.meta.annotationPoint) return []
			const bounds = editor.getShapePageBounds(shape)
			if (!bounds) return []
			return [{ id: shape.id, x: bounds.x, y: bounds.y, text, number,
				author: String(shape.meta.author || 'You'), locked: editor.isShapeOrAncestorLocked(shape) }]
		})
		if (active?.isNew && active.pageId === pageId) records.push({ ...active, text: '', number: 1 + Math.max(0, ...annotations.map(item => item.number)), author: editor.user.getName() || 'You', locked: false })
		const view = editor.getViewportScreenBounds()
		return records.map(record => ({ ...record, pos: editor.pageToViewport(record), width: view.w, height: view.h }))
			.filter(({ pos }) => pos.x >= 0 && pos.x < view.w && pos.y >= 0 && pos.y < view.h)
	}, [editor, active])

	useEffect(() => {
		if (!active) return
		const doc = editor.getContainer().ownerDocument
		const dismiss = (event: PointerEvent) => {
			if (event.target instanceof Element && event.target.closest('.annotation-bar')) return
			if (!layer.current?.contains(event.target as Node)) pointComment.set(editor, null)
		}
		doc.addEventListener('pointerdown', dismiss, true)
		return () => doc.removeEventListener('pointerdown', dismiss, true)
	}, [active, editor])

	function focusPin(id: TLShapeId) {
		layer.current?.querySelector<HTMLButtonElement>(`[data-pin="${id}"]`)?.focus({ preventScroll: true })
	}
	function remove(id: TLShapeId) {
		if (readonly || editor.isShapeOrAncestorLocked(id)) return
		editor.markHistoryStoppingPoint('delete comment')
		editor.deleteShape(id)
		pointComment.set(editor, null)
		editor.getContainer().focus()
	}

	return <div ref={layer} className="point-comments">{pins.map(pin => {
		const open = active?.id === pin.id
		const fresh = open && active.isNew
		const editable = !readonly && !pin.locked
		const width = Math.min(304, pin.width - 16)
		const left = pin.pos.x + 43 + width <= pin.width - 8 ? pin.pos.x + 43 : Math.max(8, pin.pos.x - width - 8)
		return <div key={pin.id}>
			<button className="point-pin annotation-pin" data-open={open} data-pin={pin.id} aria-label={`Annotation ${pin.number}`}
				aria-expanded={open} title={pin.text || 'New comment'} style={{ left: pin.pos.x, top: pin.pos.y }}
				onKeyDown={event => {
					if (!fresh && editable && (event.key === 'Delete' || event.key === 'Backspace')) {
						event.preventDefault(); event.stopPropagation(); remove(pin.id)
					}
				}}
				onClick={() => {
					if (!fresh && !readonly) {
						editor.setCurrentTool('annotation')
						editor.select(pin.id)
					}
					pointComment.set(editor, open ? null : { id: pin.id, x: pin.x, y: pin.y, pageId: editor.getCurrentPageId(), isNew: false })
				}}>
				{pin.number}
			</button>
			{open && <div className="point-card" style={{ left, width, top: Math.max(8, Math.min(pin.pos.y - 36, pin.height - 132)) }}>
				<CommentField text={pin.text} editable={editable} fresh={fresh}
					onCancel={() => {
						pointComment.set(editor, null)
						if (fresh) editor.getContainer().focus()
						else focusPin(pin.id)
					}}
					onSave={comment => {
						if (fresh) {
							editor.markHistoryStoppingPoint('post comment')
							const number = 1 + Math.max(0, ...pageAnnotations(editor).map(item => item.number))
							editor.createShape({ id: pin.id, type: 'geo', parentId: editor.getCurrentPageId(), x: pin.x, y: pin.y,
								props: { w: 1, h: 1 }, meta: { annotation: true, annotationPoint: true,
									annotationNumber: number, comment, author: pin.author } })
						} else if (editable && comment !== pin.text) {
							editor.markHistoryStoppingPoint('edit comment')
							editor.updateShape({ id: pin.id, type: 'geo', meta: { comment } })
						}
						finishAnnotationEdit(editor)
					}}
					onRemove={() => remove(pin.id)}/>
			</div>}
		</div>
	})}</div>
}

function CommentField({ text, editable, fresh, onSave, onCancel, onRemove }: {
	text: string; editable: boolean; fresh: boolean; onSave(text: string): void
	onCancel(): void; onRemove(): void
}) {
	const [draft, setDraft] = useState(text)
	const field = useRef<HTMLTextAreaElement>(null)
	const expanded = !!draft || !fresh
	const canSubmit = !!draft.trim() && editable
	useEffect(() => {
		if (fresh) field.current?.focus({ preventScroll: true })
	}, [fresh])
	return <form className="point-form" data-expanded={expanded} aria-label="Board comment"
		onPointerDown={e => e.stopPropagation()} onKeyDown={e => {
			e.stopPropagation()
			if (e.key === 'Escape') { e.preventDefault(); onCancel() }
		}} onSubmit={e => {
			e.preventDefault()
			e.stopPropagation()
			if (canSubmit) onSave(draft.trim())
			else onCancel()
		}}>
		<textarea ref={field} rows={expanded ? 2 : 1} aria-label="Comment" placeholder="Add a comment" readOnly={!editable}
			value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => {
				if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
					e.preventDefault()
					e.currentTarget.form?.requestSubmit()
				}
			}}/>
		<div className="point-actions">
			{!fresh && editable && <button type="button" title="Delete comment" aria-label="Delete comment" onClick={onRemove}><HugeiconsIcon icon={Delete02Icon}/></button>}
			{editable && <button className="point-post" type="submit" title="Save annotation" aria-label="Save annotation" disabled={!canSubmit}><HugeiconsIcon icon={Tick02Icon}/></button>}
		</div>
	</form>
}
