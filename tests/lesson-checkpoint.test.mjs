import assert from 'node:assert/strict'
import test from 'node:test'
import { checkpointHistory } from '../client/teaching/checkpoint.ts'

const state = { libraryId: 'lesson', stepIndex: 0, plan: { steps: [{ id: 'resize' }] } }
const lesson = { recordId: 'lesson', stepId: 'resize' }
const prompt = { type: 'prompt', promptSource: 'user', userFacingMessage: 'In-place resizing', lesson }
const message = (kind, complete = true) => ({
	type: 'action', action: { _type: 'message', text: 'Example', complete }, lesson: { ...lesson, kind },
})
const question = message('narration')
const feedback = message('discussion')

test('only completed feedback on the current checkpoint unlocks continuation', () => {
	assert.equal(checkpointHistory(state, [question, prompt, feedback]).reviewed, true)
	for (const items of [
		[question, prompt], [question, prompt, message('discussion', false)], [question, feedback],
		[question, prompt, { ...feedback, lesson: { ...feedback.lesson, stepId: 'other' } }],
		[question, prompt, { ...feedback, lesson: { ...feedback.lesson, recordId: 'other' } }],
		[question, prompt, feedback, question],
		[question, prompt, { ...prompt, lesson: undefined }, feedback],
	]) assert.equal(checkpointHistory(state, items).reviewed, false)
})

test('a restored checkpoint can receive feedback when its original narration is missing', () => {
	assert.deepEqual(checkpointHistory(state, [prompt, feedback]), { presented: false, reviewed: true })
})
