import { EditorAtom, type Editor, type TLGeoShape, type TLShapeId } from 'tldraw'

// Only a freshly drawn region should move keyboard focus into its text field.
export const annotationInput = new EditorAtom<{ id: TLShapeId; focusInput: boolean } | null>('annotation input', () => null)

// Point comments enter notebook history only when the learner posts them.
export const pointComment = new EditorAtom<
	{ id: TLShapeId; x: number; y: number; pageId: string; isNew: boolean } | null
>('point comment', () => null)

export function finishAnnotationEdit(editor: Editor) {
	annotationInput.set(editor, null)
	pointComment.set(editor, null)
	if (!editor.getIsReadonly()) {
		editor.setCurrentTool('annotation')
		editor.selectNone()
	}
	editor.getContainer().focus({ preventScroll: true })
}

export function deleteSelectedAnnotation(editor: Editor) {
	const shape = editor.getOnlySelectedShape()
	if (!shape || shape.meta.annotation !== true || editor.getEditingShapeId() ||
		editor.getIsReadonly() || editor.isShapeOrAncestorLocked(shape)) return
	editor.markHistoryStoppingPoint('delete annotation')
	editor.deleteShape(shape.id)
}

export function pageAnnotations(editor: Editor) {
	const shapes = editor.getCurrentPageShapesSorted().filter((shape): shape is TLGeoShape =>
		shape.type === 'geo' && shape.meta.annotation === true)
	const used = new Set<number>()
	let next = 1
	return shapes.map(shape => {
		const saved = shape.meta.annotationNumber
		while (used.has(next)) next++
		const number = typeof saved === 'number' && saved > 0 && !used.has(saved) ? saved : next
		used.add(number)
		const text = typeof shape.meta.comment === 'string' ? shape.meta.comment : editor.getShapeUtil(shape).getText(shape)
		return { shape, number, text: text?.trim() ?? '' }
	})
}
