import { Box, PageRecordType, createBindingId, createShapeId, structuredClone, type Editor, type TLShape, type TLShapeId } from 'tldraw'
import type { SavedBoardReference } from '../../shared/types/BoardReference'
import type { SavedLesson, TeachingState, TeachingOperationFrame } from '../../shared/types/Teaching'

/** Capture only this lesson's objects and reference dependencies, never the whole notebook. */
export function captureLessonBoard(editor: Editor, state: TeachingState, references: SavedBoardReference[]) {
	const ids = new Set<TLShapeId>(state.ownedShapeIds ?? state.createdShapeIds.map(createShapeId))
	for (const frame of Object.values(state.operationFrames ?? {})) frame.addedIds.forEach((id) => ids.add(id))
	for (const equation of Object.values(state.equations)) for (const id of Object.values(equation.targets)) ids.add(id)
	for (const ref of [...references, ...(state.highlight ? [state.highlight] : [])]) {
		if (ref.type === 'shapes') ref.shapeIds.forEach((id) => ids.add(id))
		else for (const shape of editor.getSortedChildIdsForParent(ref.pageId)) {
			const bounds = editor.getShapePageBounds(shape)
			if (bounds && Box.From(ref.bounds).collides(bounds)) ids.add(shape)
		}
	}
	for (const id of ids) {
		for (const child of editor.getSortedChildIdsForParent(id)) ids.add(child)
	}
	for (const id of [...ids]) {
		const shape = editor.getShape(id)
		if (shape) editor.getShapeAncestors(shape).forEach((parent) => ids.add(parent.id))
	}
	const shapes = [...ids].map((id) => editor.getShape(id)).filter((shape): shape is TLShape => !!shape)
	const bindings = new Map(shapes.flatMap((shape) => editor.getBindingsInvolvingShape(shape.id))
		.filter((binding) => ids.has(binding.fromId) && ids.has(binding.toId)).map((binding) => [binding.id, binding]))
	return { shapes: structuredClone(shapes), bindings: structuredClone([...bindings.values()]) }
}

/** Clone saved objects into a separate review page; original board edits stay intact. */
export function createLessonReplay(editor: Editor, record: SavedLesson): TeachingState {
	if (editor.getIsReadonly()) throw new Error('This board is read-only. Open an editable board to replay a lesson.')
	if (editor.getPages().length >= editor.options.maxPages) throw new Error('The board limit has been reached. Open the saved lesson to read it.')
	const original = record.state
	const snapshot = record.board ?? captureLessonBoard(editor, original, record.transcript.flatMap((entry) => entry.references))
	const pageId = PageRecordType.createId()
	const ids = new Map(snapshot.shapes.map((shape) => [shape.id, createShapeId()]))
	const clonedIds = new Set(ids.values())
	const shapeId = (id: TLShapeId) => ids.get(id) ?? id
	const simpleId = (id: string) => shapeId(createShapeId(id)).slice(6)
	const externalMap = Object.fromEntries([...ids].map(([old, next]) => [old.slice(6), next.slice(6)]))
	const reference = (ref: SavedBoardReference | null): SavedBoardReference | null => !ref ? null : ref.type === 'shapes'
		? { ...ref, pageId, shapeIds: ref.shapeIds.map(shapeId) } : { ...ref, pageId }
	const equations = (value: TeachingState['equations']) => Object.fromEntries(Object.entries(value).map(([key, row]) => [key,
		{ ...row, targets: Object.fromEntries(Object.entries(row.targets).map(([token, id]) => [token, shapeId(id)])) }]))
	const mapAliases = (map: Record<string, string>) => ({ ...externalMap, ...Object.fromEntries(Object.entries(map).map(([key, value]) => [key, simpleId(value)])) })
	const frames: Record<string, TeachingOperationFrame> = Object.fromEntries(Object.entries(original.operationFrames ?? {}).map(([key, frame]) => [key, {
		...frame, equations: equations(frame.equations), shapeIdMap: mapAliases(frame.shapeIdMap),
		createdShapeIds: frame.createdShapeIds.map(simpleId), highlight: reference(frame.highlight),
		addedIds: frame.addedIds.map(shapeId), visibility: Object.fromEntries(Object.entries(frame.visibility).map(([id, opacity]) => [shapeId(id as TLShapeId), opacity])),
	}]))
	const narrationOnly = !original.operationFrames || original.plan.steps.some((step, index) => {
		const count = index < original.stepIndex || index === original.stepIndex && original.phase !== 'board'
			? step.operations.length : index === original.stepIndex ? original.operationIndex : 0
		return step.operations.slice(0, count).some((_, op) => !frames[`${step.id}:${op}`])
	}) || Object.values(frames).some((frame) => frame.addedIds.some((id) => !clonedIds.has(id)))
	// Only objects with recorded operations are initially hidden. Existing reference material remains visible.
	const owned = new Set((original.ownedShapeIds ?? Object.values(original.operationFrames ?? {}).flatMap((frame) => frame.addedIds)).map(shapeId))
	editor.run(() => {
		editor.createPage({ id: pageId, meta: editor.getCurrentPage().meta, name: `Review · ${original.plan.title}`.slice(0, 100) })
		editor.setCurrentPage(pageId)
		editor.createShapes(snapshot.shapes.map((shape) => ({ ...shape, id: shapeId(shape.id),
			parentId: ids.get(shape.parentId as TLShapeId) ?? pageId,
			opacity: owned.has(shapeId(shape.id)) && !narrationOnly ? 0 : shape.opacity,
			isLocked: false,
		})))
		editor.createBindings(snapshot.bindings.map((binding) => ({ ...binding, id: createBindingId(), fromId: shapeId(binding.fromId), toId: shapeId(binding.toId) })))
	}, { history: 'record', ignoreShapeLock: true })
	return { ...structuredClone(original), sourceLessonId: record.id, libraryId: record.id, pageId,
		stepIndex: 0, operationIndex: 0, status: 'paused', phase: 'board', equations: {},
		shapeIdMap: externalMap, initialShapeIdMap: externalMap, createdShapeIds: [],
		ownedShapeIds: [...owned], operationFrames: frames, presentedSteps: [], explainedSteps: [],
		narrationProgress: undefined, highlight: null, error: undefined,
		// Legacy transcripts can replay against copied visuals without regenerating their diagrams.
		narrationOnlyReplay: narrationOnly,
	}
}
