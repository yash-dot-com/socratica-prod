import assert from 'node:assert/strict'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { editKey, readObject, workerEnvironment, writePrivateObject } from '../scripts/desktop-settings.mjs'

test('desktop keys atomically persist with private permissions and override only the intended Worker bindings', async () => {
	const root = await mkdtemp(join(tmpdir(), 'socratica-keys-'))
	try {
		const settings = editKey({}, 'openai', ' sample-openai-key ')
		const env = { ANTHROPIC_API_KEY: 'inherited-anthropic-key', UNRELATED_SECRET: 'do-not-pass' }
		await writePrivateObject(root, 'providers.json', settings)
		assert.equal((await stat(join(root, 'providers.json'))).mode & 0o777, 0o600)
		assert.deepEqual(workerEnvironment(await readObject(join(root, 'providers.json')), env), {
			OPENAI_API_KEY: 'sample-openai-key', ANTHROPIC_API_KEY: 'inherited-anthropic-key',
		})
		assert.deepEqual(workerEnvironment(editKey(settings, 'openai', ''), { OPENAI_API_KEY: 'inherited' }), {})
		assert.throws(() => editKey(settings, '__proto__', 'invalid'))
		assert.throws(() => editKey(settings, 'openai', 'multiple words'))
	} finally { await rm(root, { recursive: true, force: true }) }
})
