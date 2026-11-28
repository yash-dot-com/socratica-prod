import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

const source = readFileSync(new URL('../client/agent/managers/AgentVoiceManager.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const exports = {}
new Function('require', 'exports', 'moduleUrl', js.replaceAll('import.meta.url', 'moduleUrl'))((id) => {
	if (id === 'tldraw') return { atom: (_name, value) => ({ get: () => value, update: (fn) => { value = fn(value) } }) }
	if (id === './BaseAgentManager') return { BaseAgentManager: class { constructor(agent) { this.agent = agent } } }
	return {}
}, exports, import.meta.url)

test('speech resumes within the settle window and submits each completed turn once', (t) => {
	t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 })
	const questions = []
	let holds = 0
	const manager = new exports.AgentVoiceManager({
		interrupt: ({ input }) => questions.push(input.userMessages[0]),
		requests: { isGenerating: () => false },
		teaching: { hold: () => holds++ },
		editor: { getViewportPageBounds: () => ({}) },
		context: { getItems: () => [] },
	})
	manager.trace = () => {}
	manager.patch({ active: true, phase: 'listening' })

	manager.receive({ event: 'vad.speech_start' })
	manager.receive({ event: 'transcript.final', text: 'Explain' })
	t.mock.timers.tick(350)
	assert.equal(questions.length, 0)
	manager.receive({ event: 'vad.speech_start' })
	t.mock.timers.tick(300)
	assert.equal(questions.length, 0)
	manager.receive({ event: 'transcript.final', text: 'how this circuit works' })
	t.mock.timers.tick(400)
	assert.deepEqual(questions, ['Explain how this circuit works'])

	manager.receive({ event: 'vad.speech_start' })
	manager.receive({ event: 'transcript.final', text: '' })
	assert.equal(manager.isInputPending(), false)
	manager.receive({ event: 'vad.speech_start' })
	manager.patch({ question: { ...manager.getState().question, slow: true } })
	manager.retryQuestion()
	assert.equal(questions.length, 1, 'retry cannot interrupt the learner’s follow-up')
	manager.receive({ event: 'transcript.final', text: 'Why does the bulb go out?' })
	t.mock.timers.tick(400)
	assert.deepEqual(questions, ['Explain how this circuit works', 'Why does the bulb go out?'])
	assert.equal(holds, 4)
})
