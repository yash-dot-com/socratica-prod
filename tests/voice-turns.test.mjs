import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

const source = readFileSync(new URL('../client/agent/managers/AgentVoiceManager.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const exports = {}
const voiceTypes = {}
const voiceSource = readFileSync(new URL('../shared/types/Voice.ts', import.meta.url), 'utf8')
new Function('exports', ts.transpileModule(voiceSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(voiceTypes)
const storage = new Map()
new Function('require', 'exports', 'moduleUrl', 'localStorage', js.replaceAll('import.meta.url', 'moduleUrl'))((id) => {
	if (id === 'tldraw') return { atom: (_name, value) => ({ get: () => value, update: (fn) => { value = fn(value) } }) }
	if (id === './BaseAgentManager') return { BaseAgentManager: class { constructor(agent) { this.agent = agent } } }
	if (id === '../../../shared/types/Voice') return voiceTypes
	return {}
}, exports, import.meta.url, { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) })

test('spoken language persists across notebook sessions and stays fixed while voice is active', (t) => {
	t.after(() => storage.clear())
	const manager = new exports.AgentVoiceManager({})
	assert.equal(manager.getState().language, 'en-IN')
	manager.setLanguage('ta-IN')
	assert.equal(manager.getLanguageName(), 'Tamil')
	manager.patch({ active: true })
	manager.setLanguage('hi-IN')
	const reopened = new exports.AgentVoiceManager({})
	assert.equal(manager.getState().language, 'ta-IN')
	assert.equal(reopened.getState().language, 'ta-IN')
})

function registerComposer(manager, questions) {
	manager.registerComposerSubmit(() => {
		const text = manager.getState().partial
		manager.prepareComposerQuestion(text)
		questions.push(text)
	})
}

test('speech resumes within the edit window and submits each completed turn once', (t) => {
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
	registerComposer(manager, questions)

	manager.receive({ event: 'vad.speech_start' })
	manager.receive({ event: 'transcript.final', text: 'Explain' })
	t.mock.timers.tick(350)
	assert.equal(questions.length, 0)
	manager.receive({ event: 'vad.speech_start' })
	assert.equal(manager.getState().autoSendAt, undefined)
	t.mock.timers.tick(300)
	assert.equal(questions.length, 0)
	manager.receive({ event: 'transcript.final', text: 'how this circuit works' })
	assert.equal(manager.getState().partial, 'Explain how this circuit works')
	t.mock.timers.tick(voiceTypes.VOICE_AUTO_SEND_MS - 1)
	assert.deepEqual(questions, [])
	t.mock.timers.tick(1)
	assert.deepEqual(questions, ['Explain how this circuit works'])
	assert.equal(manager.getState().question.status, 'queued')
	assert.equal(manager.getState().partial, '')

	manager.receive({ event: 'vad.speech_start' })
	manager.receive({ event: 'transcript.final', text: '' })
	assert.equal(manager.isInputPending(), false)
	manager.receive({ event: 'vad.speech_start' })
	manager.patch({ question: { ...manager.getState().question, slow: true } })
	manager.retryQuestion()
	assert.equal(questions.length, 1, 'retry cannot interrupt the learner’s follow-up')
	manager.receive({ event: 'transcript.final', text: 'Why does the bulb go out?' })
	t.mock.timers.tick(voiceTypes.VOICE_AUTO_SEND_MS)
	assert.deepEqual(questions, ['Explain how this circuit works', 'Why does the bulb go out?'])
	assert.equal(holds, 2, 'only recognized questions hold playback')
})

test('taking the dictated draft cancels auto-send and ignores unfinished recognition', (t) => {
	t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 })
	const questions = []
	const manager = new exports.AgentVoiceManager({
		requests: { isGenerating: () => false },
		teaching: { hold() {}, setNarrator() {} },
	})
	manager.trace = () => {}
	manager.patch({ active: true, phase: 'listening' })
	registerComposer(manager, questions)

	manager.receive({ event: 'transcript.final', text: 'Review the diagram' })
	t.mock.timers.tick(voiceTypes.VOICE_AUTO_SEND_MS - 1)
	assert.equal(manager.takeComposerTranscript(), 'Review the diagram')
	assert.equal(manager.getState().autoSendAt, undefined)
	t.mock.timers.tick(voiceTypes.VOICE_AUTO_SEND_MS)
	assert.deepEqual(questions, [])

	manager.receive({ event: 'transcript.partial', text: 'Explain the' })
	assert.equal(manager.takeComposerTranscript(), 'Explain the')
	manager.receive({ event: 'transcript.final', text: 'Explain the voltage' })
	assert.equal(manager.getState().partial, '')
	t.mock.timers.tick(voiceTypes.VOICE_AUTO_SEND_MS)
	assert.deepEqual(questions, [])

	manager.receive({ event: 'transcript.final', text: 'What is voltage?' })
	t.mock.timers.tick(voiceTypes.VOICE_AUTO_SEND_MS)
	assert.deepEqual(questions, ['What is voltage?'])
	manager.receive({ event: 'transcript.final', text: 'How do I measure it?' })
	manager.stop()
	assert.equal(manager.getState().autoSendAt, undefined)
	t.mock.timers.tick(voiceTypes.VOICE_AUTO_SEND_MS)
	assert.deepEqual(questions, ['What is voltage?'])
})

test('VAD noise and echoed audio do not hold narration or restart recognition', async (t) => {
	t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 10000 })
	const questions = []
	const narration = []
	let holds = 0
	let cancels = 0
	let reconnects = 0
	let finishSpeech
	const manager = new exports.AgentVoiceManager({
		interrupt: ({ input }) => questions.push(input.userMessages[0]),
		requests: { isGenerating: () => false },
		teaching: { hold: () => holds++ },
		editor: { getViewportPageBounds: () => ({}) },
		context: { getItems: () => [] },
	})
	manager.trace = () => {}
	registerComposer(manager, questions)
	manager.recoverMicrophone = () => reconnects++
	manager.speaker = {
		speak(text) {
			narration.push(text)
			manager.patch({ phase: 'speaking' })
			return new Promise((resolve) => { finishSpeech = resolve })
		},
		cancel() { cancels++; finishSpeech?.() },
	}
	manager.patch({ active: true, phase: 'listening' })
	manager.receive({ event: 'vad.speech_start' })
	assert.equal(manager.isInputPending(), false, 'an unconfirmed sound must not stall the tutor')
	const speech = manager.queueSpeech('Here we can combine clues from earlier tokens.', 'lesson')
	await Promise.resolve()
	assert.equal(narration.length, 1, 'an unconfirmed VAD signal must not block the next narration')
	manager.receive({ event: 'transcript.partial', text: 'Combine clues' })
	manager.receive({ event: 'transcript.final', text: 'Combine clues from earlier tokens.' })
	manager.receive({ event: 'vad.speech_start' })
	manager.receive({ event: 'vad.speech_end' })
	t.mock.timers.tick(5000)
	assert.equal(manager.getState().phase, 'speaking')
	assert.equal(manager.getState().error, null)
	assert.equal(manager.isInputPending(), false)
	assert.deepEqual([holds, cancels, reconnects], [0, 0, 0])

	manager.receive({ event: 'transcript.partial', text: 'What does' })
	manager.receive({ event: 'vad.speech_end' })
	t.mock.timers.tick(5000)
	assert.equal(manager.getState().phase, 'speaking')
	assert.match(manager.getState().error, /did not finish/)
	assert.deepEqual([holds, cancels, reconnects], [0, 0, 0])

	manager.receive({ event: 'transcript.final', text: 'Pause.' })
	await speech
	t.mock.timers.tick(voiceTypes.VOICE_AUTO_SEND_MS)
	assert.deepEqual(questions, ['Pause.'])
	assert.deepEqual([holds, cancels, reconnects], [1, 1, 0])
})
