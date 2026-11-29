import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'
import * as zod from 'zod'
import { editKey, workerEnvironment } from '../scripts/desktop-settings.mjs'
import * as webSearchTypes from '../shared/types/WebSearch.ts'

const source = readFileSync(new URL('../worker/do/searchWeb.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } })
const worker = {}
new Function('require', 'exports', outputText)((id) => {
	if (id === 'zod') return zod
	assert.equal(id, '../../shared/types/WebSearch')
	return webSearchTypes
}, worker)

test('retired search credentials are ignored in existing desktop settings', () => {
	assert.deepEqual(workerEnvironment({ BRAVE_SEARCH_API_KEY: 'old' }, {}), {})
	assert.throws(() => editKey({}, 'brave', 'old'), /Choose a provider/)
})

test('Anthropic search results and Gemini grounding URLs share safe source handling', async () => {
	async function* events() {
		yield { type: 'tool-result', toolName: 'web_search', output: [
			{ type: 'web_search_result', url: 'https://example.org/a', title: 'A' },
			{ type: 'web_search_result', url: 'https://password@example.org/private', title: 'Private' },
		] }
		yield { type: 'source', sourceType: 'url', url: 'https://example.org/a', title: 'A' }
		yield { type: 'source', sourceType: 'url', url: 'javascript:alert(1)' }
		yield { type: 'text-delta', text: 'answer' }
	}
	const results = []
	const parts = []
	for await (const delta of worker.streamSearchText(events(), result => results.push(result))) parts.push(delta)
	assert.deepEqual(parts, ['answer'])
	assert.deepEqual(results, [{ status: 'complete', sources: [{ title: 'A', url: 'https://example.org/a', description: '' }] }])
})

test('native search retains tool sources when streamed JSON lacks citation annotations', async () => {
	const url = 'https://science.nasa.gov/moon/moon-phases/'
	async function* events() {
		yield { type: 'tool-result', toolName: 'web_search', output: { sources: [
			{ type: 'url', url }, { type: 'url', url: url + '?utm_source=openai' }, { type: 'url', url: 'javascript:alert(1)' },
			{ type: 'api', name: 'internal' },
		] } }
		yield { type: 'text-delta', text: '{"actions":[' }
		yield { type: 'text-delta', text: ']}' }
	}
	const results = []
	const text = []
	for await (const delta of worker.streamSearchText(events(), result => results.push(result))) text.push(delta)
	assert.equal(text.join(''), '{"actions":[]}')
	assert.deepEqual(results, [{ status: 'complete', sources: [{ title: 'science.nasa.gov', url, description: '' }] }])
})
