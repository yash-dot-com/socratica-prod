import test from 'node:test'
import assert from 'node:assert/strict'
import { FocusedColor, asColor } from '../shared/format/FocusedColor.ts'

test('pink and light-pink pass the focused colour schema', () => {
	// Regression: these used to be rejected by the enum, so a create/pen
	// action asking for pink failed validation before asColor could map it.
	assert.equal(FocusedColor.safeParse('pink').success, true)
	assert.equal(FocusedColor.safeParse('light-pink').success, true)
})

test('pink maps to the nearest tldraw palette colours, keeping light distinct', () => {
	assert.equal(asColor('pink'), 'red')
	assert.equal(asColor('light-pink'), 'light-red')
})

test('existing colours pass through and unknown colours still fall back to black', () => {
	for (const color of FocusedColor.options) {
		if (color === 'pink' || color === 'light-pink') continue
		assert.equal(asColor(color), color)
	}
	assert.equal(asColor('magenta'), 'black')
	assert.equal(asColor(''), 'black')
})
