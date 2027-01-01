import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

// Same isolated TypeScript transpilation approach as the voice provider tests.
function load(path) {
	const source = readFileSync(new URL(path, import.meta.url), 'utf8')
	const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
	const exports = {}
	new Function('require', 'exports', js)(() => { throw new Error('Unexpected dependency') }, exports)
	return exports
}
const { providerSpeechError } = load('../client/voice/errors.ts')

test('429 rate limits stay retryable even when worded as quota or credits', () => {
	for (const frame of [
		{ status: 429, message: 'Quota exceeded for this minute. Try again shortly.' },
		{ data: { status_code: 429, code: 'QUOTA_EXCEEDED', message: 'Rate limit reached' } },
		{ status: 408, message: 'Request timed out against the quota window' },
	]) {
		const error = providerSpeechError(frame)
		assert.equal(error.retryable, true, JSON.stringify(frame))
	}
	assert.equal(providerSpeechError({ status: 429, message: 'Quota exceeded' }).status, 429)
})

test('permanent provider errors stay non-retryable', () => {
	for (const frame of [
		{ status: 429, code: 'insufficient_credits', message: 'Account credits exhausted. Add credits to continue.' },
		{ status: 401, message: 'Unauthorized' },
		{ status: 403, message: 'Quota exceeded for this account' },
		{ status: 400, message: 'Invalid speaker for this language' },
		{ code: 'QUOTA_EXCEEDED', message: 'Quota exceeded for this account' },
		{ message: 'Invalid API key' },
	]) {
		assert.equal(providerSpeechError(frame).retryable, false, JSON.stringify(frame))
	}
})

test('server and unknown errors stay retryable', () => {
	assert.equal(providerSpeechError({ status: 500, message: 'Internal error' }).retryable, true)
	assert.equal(providerSpeechError({ message: 'Connection reset' }).retryable, true)
})
