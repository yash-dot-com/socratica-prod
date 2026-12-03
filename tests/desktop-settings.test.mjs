import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { editKey, readObject, workerEnvironment, writePrivateObject } from '../scripts/desktop-settings.mjs'

async function assertPrivateFile(file) {
	if (process.platform !== 'win32') {
		assert.equal((await stat(file)).mode & 0o777, 0o600)
		return
	}
	// NTFS inherits the per-user directory ACL; fs.stat().mode reports 0666 regardless.
	const powershell = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
	const script = [
		'$acl = [System.IO.File]::GetAccessControl($env:SOCRATICA_TEST_FILE)',
		'$allow = $acl.GetAccessRules($true, $true, [System.Security.Principal.SecurityIdentifier]) | Where-Object AccessControlType -eq Allow',
		'ConvertTo-Json -Compress -InputObject @($allow | Select-Object IsInherited, @{n="sid";e={$_.IdentityReference.Value}})',
	].join('\n')
	const rules = JSON.parse(execFileSync(powershell, ['-NoProfile', '-NonInteractive', '-Command', script], {
		encoding: 'utf8', env: { ...process.env, SOCRATICA_TEST_FILE: file }, windowsHide: true,
	}))
	assert.ok(rules.length > 0 && rules.every(rule => rule.IsInherited))
	const broadPrincipals = new Set(['S-1-1-0', 'S-1-5-11', 'S-1-5-32-545', 'S-1-5-32-546'])
	assert.ok(rules.every(rule => !broadPrincipals.has(rule.sid)), 'Settings file grants access to a broad principal')
}

test('desktop keys atomically persist with private permissions and override only the intended Worker bindings', async () => {
	const root = await mkdtemp(join(tmpdir(), 'socratica-keys-'))
	try {
		const settings = editKey({}, 'openai', ' sample-openai-key ')
		const env = { ANTHROPIC_API_KEY: 'inherited-anthropic-key', UNRELATED_SECRET: 'do-not-pass' }
		await writePrivateObject(root, 'providers.json', settings)
		await assertPrivateFile(join(root, 'providers.json'))
		assert.deepEqual(workerEnvironment(await readObject(join(root, 'providers.json')), env), {
			OPENAI_API_KEY: 'sample-openai-key', ANTHROPIC_API_KEY: 'inherited-anthropic-key',
		})
		assert.deepEqual(workerEnvironment(editKey(settings, 'openai', ''), { OPENAI_API_KEY: 'inherited' }), {})
		assert.throws(() => editKey(settings, '__proto__', 'invalid'))
		assert.throws(() => editKey(settings, 'openai', 'multiple words'))
	} finally { await rm(root, { recursive: true, force: true }) }
})
