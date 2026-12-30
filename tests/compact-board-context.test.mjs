import assert from 'node:assert/strict'
import test from 'node:test'
import { boardRows, createGroup } from '../shared/schema/compactBoardContext.ts'

const shapes = Array.from({ length: 650 }, (_, i) => ({
	x: -i - 0.25, y: i, w: 44, h: 20, type: 'rectangle', shapeId: 'node' + i, text: i % 2 ? 'A "quoted" label π' : '',
}))
function unpack(json) {
	const { fields, rows } = JSON.parse(json)
	return rows.map(row => Object.fromEntries(fields.map((key, i) => [key, row[i]])))
}

test('large shape lists round-trip with exact labels, order and coordinates', () => {
	const packed = boardRows(shapes)
	assert.deepEqual(unpack(packed), shapes)
	assert(packed.length < JSON.stringify(shapes).length * 0.7)
	assert.equal(boardRows(shapes.slice(0, 3)), undefined)
	assert.equal(boardRows([...shapes, { ...shapes[0], extra: null }]), undefined)
	assert.equal(boardRows([...shapes, { ...shapes[0], text: undefined }]), undefined)
})

test('grouping preserves intents and stops at edits, incomplete actions, field changes and chat boundaries', () => {
	const history = shapes.map(({ type, ...rest }, i) => ({
		type: 'action', action: { _type: 'create', complete: true, time: i, intent: 'Label ' + i, shape: { _type: type, ...rest } },
	}))
	for (const boundary of [
		{ type: 'prompt' },
		{ type: 'action', action: { _type: 'move', complete: true } },
		{ type: 'action', action: { ...history[0].action, complete: false } },
		{ type: 'action', action: { ...history[0].action, shape: { _type: 'arrow', fromId: 'node1' } } },
	]) {
		const rows = [...history.slice(0, 12), boundary, ...history.slice(12)]
		const first = createGroup(rows, 0)
		assert.equal(first.count, 12)
		assert.deepEqual(unpack(first.text.slice(first.text.indexOf('{'))),
			history.slice(0, 12).map(({ action }) => ({ ...action.shape, intent: action.intent })))
		assert.equal(createGroup(rows, 13).count, history.length - 12)
	}
})

test('alternating arrows, nodes and optional labels share layouts without reordering', () => {
	const history = Array.from({ length: 180 }, (_, i) => {
		const shape = i % 3 === 2
			? { _type: 'arrow', shapeId: 'a' + i, fromId: 'node' + (i - 2), toId: 'node' + (i - 1),
				x1: -20, y1: 4.5, x2: 63, y2: 31, bend: -2, text: null }
			: { _type: 'rectangle', shapeId: 'node' + i, x: i, y: -2, w: 30, h: 40,
				...(i % 3 === 0 ? { text: 'A "label" — π' } : {}) }
		return { type: 'action', action: { _type: 'create', intent: 'Place ' + i, shape, complete: true } }
	})
	const group = createGroup(history, 0)
	assert.equal(group.count, history.length)
	const { fieldsByLayout, rows } = JSON.parse(group.text.slice(group.text.indexOf('{')))
	assert.equal(Object.keys(fieldsByLayout).length, 3)
	assert.deepEqual(rows.map(([layout, ...cells]) => Object.fromEntries(fieldsByLayout[layout].map((key, i) => [key, cells[i]]))),
		history.map(({ action }) => ({ ...action.shape, intent: action.intent })))
	assert(group.text.length < JSON.stringify(history.map(item => item.action)).length * 0.7)
})
