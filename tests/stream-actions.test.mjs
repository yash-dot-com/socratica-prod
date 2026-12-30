import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseActionStream } from '../worker/do/streamActions.ts'

async function* split(text, width) {
	for (let i = 0; i < text.length; i += width) yield text.slice(i, i + width)
}

const complete = stream => Array.fromAsync(stream).then(events =>
	events.filter(e => e.complete).map(({ complete, time, ...action }) => action))

test('drawing, lesson and text actions survive escapes, unicode and arbitrary network boundaries', async () => {
	const actions = [
		{ _type: 'message', text: 'Use { "quotes": ["inside"] }, π, 🌍 and trailing backslashes \\' },
		{ _type: 'teach', plan: { steps: [{ operations: [{ type: 'draw', shapes: [{ text: ']}[' }] }] }] } },
		...Array.from({ length: 400 }, (_, i) => ({ _type: 'create', shape: { shapeId: String(i), x: i, y: -i - 1 } })),
	]
	const json = JSON.stringify({ actions })
	for (const width of [1, 13, 256, json.length]) {
		assert.deepEqual(await complete(parseActionStream(split(json, width))), actions)
	}
	assert.deepEqual(await complete(parseActionStream(split(JSON.stringify({ metadata: {}, actions }), 7))), actions)
})

test('prefilled turns display the first finished shape before waiting for the next delta', async () => {
	const prefill = '{"actions": [{"_type":'
	let advanced = false
	async function* chunks() {
		yield '"create","shape":{"text":"Hi"}}'
		advanced = true
		yield ',{"_type":"message","text":"hello'
		yield ' world"}]}'
	}
	const events = parseActionStream(chunks(), prefill)
	const first = await events.next()
	assert.equal(first.value.complete, true)
	assert.equal(first.value._type, 'create')
	assert.equal(advanced, false)
	const preview = await events.next()
	assert.equal(preview.value.complete, false)
	assert.equal(preview.value.text, 'hello')
	assert.deepEqual(await complete(events), [{ _type: 'message', text: 'hello world' }])
})

test('empty reviews, provider failures and interrupted diagrams never invent a completed action', async () => {
	assert.deepEqual(await complete(parseActionStream(split('{"actions":[]}', 3))), [])
	const items = []
	await assert.rejects(async () => {
		for await (const action of parseActionStream(split('{"actions":[{"_type":"create","shape":{"text":"broken', 54))) {
			if (action.complete) items.push(action)
		}
	}, /ended partway/)
	assert.deepEqual(items, [])
	async function* fail() { yield '{"actions":[]}'; throw new Error('Disconnected') }
	await assert.rejects(complete(parseActionStream(fail())), /Disconnected/)
})

test('lesson drafts publish closed steps immediately, never guessed steps', async () => {
	const step = { id: 'one', intent: 'Explain', operations: [{ type: 'draw', shapes: [{ text: 'a ]} {"' }] }], narration: 'Done' }
	const header = '{"actions":[{"_type":"teach","plan":{"id":"id","steps":['
	const encoded = JSON.stringify(step)
	async function* send() {
		yield header + encoded.slice(0, -1)
		yield '},' + encoded.slice(0, -1)
		yield '}]}}]}'
	}
	const events = await Array.fromAsync(parseActionStream(send()))
	assert.deepEqual(events.map(event => [event.complete, event.plan.steps.length]), [[false, 0], [false, 1], [true, 2]])
	assert.deepEqual(events[1].plan.steps, [step])
	for (const width of [1, 2, 15, 222]) {
		const json = header + encoded + ',' + encoded + ']}}]}'
		const partials = await Array.fromAsync(parseActionStream(split(json, width)))
		assert.deepEqual(partials.at(-1).plan.steps, [step, step])
		for (const partial of partials.slice(0, -1)) {
			for (const entry of partial.plan.steps) assert.deepEqual(entry, step)
		}
	}
})

test('a geometric preview waits for the full coordinate even across a decimal split', async () => {
	async function* coords() {
		yield '{"actions":[{"_type":"create","shape":{"_type":"rectangle","x":-12.3,"y":0,"w":120,"h":1'
		yield '0.5,'
		yield '"color":"blue"},"intent":"Draw"}]}'
	}
	const results = await Array.fromAsync(parseActionStream(coords()))
	assert.deepEqual(results.map(event => [event.complete, event.shape.h]), [[false, 10.5], [true, 10.5]])
})

const lessonHeader = { id: 'graph', title: 'A graph', strategy: 'draw-then-explain' }
const nodes = Array.from({ length: 40 }, (_, i) => ({
	_type: 'rectangle', shapeId: 'id' + i, note: 'π "quoted" \\ ]}', x: i - 0.25, y: 4, w: 100, h: 50,
	color: 'blue', fill: 'none',
}))
const lessonStep = i => ({
	id: 'step' + i, intent: 'Build', narration: 'Connect nodes',
	operations: [{ type: 'draw', shapes: i === 0 ? nodes : [nodes[0]] }],
})

test('opt-in stream previews a closed shape before its step and sends each closed step once', async () => {
	const steps = Array.from({ length: 24 }, (_, i) => lessonStep(i))
	const teach = { _type: 'teach', plan: { ...lessonHeader, steps } }
	const json = JSON.stringify({ actions: [{ _type: 'message', text: 'Hi' }, teach] })
	for (const width of [1, 7, 24, 113]) {
		const deltas = []
		const events = await Array.fromAsync(parseActionStream(split(json, width), '', { previewShapes: true, send: async delta => { deltas.push(delta) } }))
		assert.deepEqual(deltas[0].shapes, [nodes[0]])
		assert.equal(deltas[0].steps.length, 0)
		const streamed = []
		for (const delta of deltas) {
			assert.equal(delta.planId, lessonHeader.id)
			assert.equal(delta.stepOffset, streamed.length)
			streamed.push(...delta.steps)
		}
		assert.deepEqual(streamed, steps.slice(0, streamed.length))
		assert(streamed.length >= 23)
		assert.deepEqual(events.at(-1).plan, teach.plan)
		assert.equal(events.at(-1).complete, true)
		assert.deepEqual(events.filter(event => event._type === 'teach' && !event.complete).map(event => event.plan.steps), [[]])
		assert(JSON.stringify([events, deltas]).length < json.length * 4)
	}
})

test('partial shapes, later operations and non-drawing operations never become early previews', async () => {
	const first = lessonStep(0)
	const doc = JSON.stringify({ actions: [{ _type: 'teach', plan: { ...lessonHeader, steps: [first] } }] })
	const cutoff = doc.indexOf(JSON.stringify(nodes[0])) + JSON.stringify(nodes[0]).length - 1
	const deltas = []
	const publish = { previewShapes: true, send: async delta => { deltas.push(delta) } }
	await assert.rejects(Array.fromAsync(parseActionStream(split(doc.slice(0, cutoff), 7), '', publish)), /partway/)
	assert.deepEqual(deltas, [])
	first.operations.unshift({ type: 'equation', left: [{ id: 'x', text: 'x' }], right: [{ id: 'n', text: '1' }] })
	const actions = [{ _type: 'teach', plan: { ...lessonHeader, steps: [first, lessonStep(1)] } }]
	assert.deepEqual(await complete(parseActionStream(split(JSON.stringify({ actions }), 11), '', publish)), actions)
	assert.deepEqual(deltas.flatMap(delta => delta.shapes), [])
})

test('manual plans can receive incremental steps without speculative drawing traffic', async () => {
	const steps = [lessonStep(0), lessonStep(1)]
	const actions = [{ _type: 'teach', plan: { ...lessonHeader, steps } }]
	const deltas = []
	const publish = { previewShapes: false, send: async delta => { deltas.push(delta) } }
	assert.deepEqual(await complete(parseActionStream(split(JSON.stringify({ actions }), 1), '', publish)), actions)
	assert.deepEqual(deltas.flatMap(delta => delta.shapes), [])
	assert.deepEqual(deltas.flatMap(delta => delta.steps), steps)
})
