import assert from 'node:assert/strict'
import test from 'node:test'
import { diagramReview } from '../client/teaching/diagramReview.ts'

const steps = [
	{ id: 'first', operations: [{ type: 'draw' }, { type: 'equation' }] },
	{ id: 'second', operations: [{ type: 'draw' }] },
	{ id: 'question', operations: [] },
]
const state = {
	plan: { steps }, reviewAtEnd: true, stepIndex: 1,
	createdShapeIds: ['a', 'b', 'hidden'],
	operationFrames: {
		'first:0': { addedIds: ['shape:a', 'shape:hidden'] },
		'first:1': { addedIds: ['shape:token'] },
		'second:0': { addedIds: ['shape:b'] },
	},
}
const visible = id => id !== 'shape:hidden'

test('planned lessons review the full visible diagram only after the final drawing', () => {
	assert.equal(diagramReview({ ...state, stepIndex: 0 }, visible), undefined)
	const review = diagramReview(state, visible)
	assert.deepEqual(review, {
		shapeIds: ['shape:a', 'shape:token', 'shape:b'], movableIds: ['a', 'b'], reviewedSteps: ['first', 'second'],
	})
	assert.equal(diagramReview({ ...state, stepIndex: 2 }, visible), undefined)
	assert.equal(diagramReview({ ...state, reviewedDiagramSteps: review.reviewedSteps }, visible), undefined)
	assert.equal(diagramReview({ ...state, sourceLessonId: 'original' }, visible), undefined)
})

test('final visibility changes precede review and empty boards skip it', () => {
	const plan = { steps: [...steps, { id: 'show', operations: [{ type: 'reveal' }] }] }
	assert.equal(diagramReview({ ...state, plan }, visible), undefined)
	assert.deepEqual(diagramReview({ ...state, plan, stepIndex: 3 }, visible).movableIds, ['a', 'b'])
	assert.equal(diagramReview(state, () => false), undefined)
	assert.equal(diagramReview({ ...state, createdShapeIds: [] }, visible), undefined)
})

test('ordinary tutoring keeps per-step review scoped to the new shapes', () => {
	assert.deepEqual(diagramReview({ ...state, reviewAtEnd: false }, visible), {
		shapeIds: ['shape:b'], movableIds: ['b'], reviewedSteps: ['second'],
	})
})
