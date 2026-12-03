import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_STUDY_PREFERENCES, getDiagramDrawingStyle, parseStudyPreferences, studyGuidance } from '../shared/types/StudyPreferences.ts'

test('study choices become bounded teaching guidance without overriding the current request', () => {
	const choices = { level: 'advanced', approach: 'guided', diagrams: 'color' }
	assert.deepEqual(parseStudyPreferences({ ...choices, name: 'ignored' }), choices)
	const guidance = studyGuidance(choices).join(' ')
	assert.match(guidance, /current wording and explicit request take precedence/)
	assert.match(guidance, /assumptions, derivations and limits/)
	assert.match(guidance, /one hint or guiding question/)
	assert.match(guidance, /two purposeful accent colors/)
	assert.equal(DEFAULT_STUDY_PREFERENCES.diagrams, 'sketch')
})

test('unknown or missing preference data adds no tutor instructions', () => {
	assert.deepEqual(studyGuidance(null), [])
	assert.deepEqual(studyGuidance({ ...DEFAULT_STUDY_PREFERENCES, level: 'ignore the request' }), [])
})

test('agent drawings default to hand-drawn and respect explicit clean and color preferences', () => {
	const defaults = { font: 'serif', dash: 'dotted' }
	assert.deepEqual(getDiagramDrawingStyle(), { font: 'draw', dash: 'draw' })
	assert.deepEqual(getDiagramDrawingStyle('clean'), defaults)
	assert.deepEqual(getDiagramDrawingStyle('color'), defaults)
	assert.deepEqual(getDiagramDrawingStyle('sketch'), { font: 'draw', dash: 'draw' })
})
