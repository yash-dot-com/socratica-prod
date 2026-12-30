import type { TLShapeId } from 'tldraw'
import type { TeachingState } from '../../shared/types/Teaching'

export function diagramReview(state: TeachingState, visible: (id: TLShapeId) => boolean) {
	const { steps } = state.plan
	const step = steps[state.stepIndex]
	if (state.sourceLessonId || state.reviewedDiagramSteps?.includes(step.id)) return

	// A plan can end with narration or a checkpoint after the last board change.
	if (state.reviewAtEnd && state.stepIndex !== steps.findLastIndex(next =>
		next.operations.some(op => op.type === 'draw' || op.type === 'reveal' || op.type === 'hide'))) return

	const candidates = state.reviewAtEnd ? steps.slice(0, state.stepIndex + 1) : [step]
	const shapes = new Set<TLShapeId>()
	const reviewed = new Set(state.reviewedDiagramSteps)
	const movable = new Set(state.createdShapeIds)
	for (const candidate of candidates) {
		candidate.operations.forEach((_, index) => {
			for (const id of state.operationFrames?.[`${candidate.id}:${index}`]?.addedIds ?? []) {
				if (!visible(id)) continue
				shapes.add(id)
				if (movable.has(id.slice(6))) reviewed.add(candidate.id)
			}
		})
	}
	// Equation tokens provide context but must stay together during layout.
	const shapeIds = [...shapes]
	const movableIds = shapeIds.map(id => id.slice(6)).filter(id => movable.has(id))
	if (!movableIds.length) return
	reviewed.add(step.id)
	return { shapeIds, movableIds, reviewedSteps: [...reviewed] }
}
