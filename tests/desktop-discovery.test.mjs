import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { desktopSearchPath, discoverMcpServers, findExecutable } from '../scripts/desktop-discovery.mjs'

const stdio = { command: process.execPath, args: ['server.mjs'], type: 'stdio' }

test('desktop discovers existing local MCP servers without starting any or importing account credentials', async () => {
	const root = await mkdtemp(join(tmpdir(), 'socratica-mcp-config-'))
	try {
		await writeFile(join(root, 'codex'), '#!/bin/sh\nexit 0\n', { mode: 0o700 })
		await writeFile(join(root, '.claude.json'), JSON.stringify({ mcpServers: {
			atlas: stdio, remote: { type: 'http', url: 'https://example.test' }, missing: { command: 'not-installed-here' },
		}, projects: { elsewhere: { mcpServers: { scoped: stdio } } } }))
		await writeFile(join(root, 'mcp.json'), JSON.stringify({ mcpServers: { direct: { command: process.execPath } } }))
		const env = { PATH: root, OPENAI_API_KEY: 'app-secret', SERVER_HINT: 'explicit-config' }
		const result = await discoverMcpServers(root, { home: root, env, paths: [root], call: async (bin, args, options) => {
			assert.equal(bin, join(root, 'codex'))
			assert.deepEqual(args, ['mcp', 'list', '--json'])
			assert.equal(options.env.OPENAI_API_KEY, undefined)
			return { stdout: JSON.stringify([
				{ name: 'shapes', enabled: true, transport: { ...stdio, cwd: root, env_vars: ['OPENAI_API_KEY', 'SERVER_HINT'] } },
				{ name: 'off', enabled: false, transport: stdio },
			]) }
		} })
		assert.deepEqual(Object.keys(result), ['direct', 'Claude Code · atlas', 'Codex · shapes'])
		assert.deepEqual(result.direct.args, [])
		assert.deepEqual(result['Codex · shapes'], { command: process.execPath, args: ['server.mjs'], cwd: root, env: { PATH: root, SERVER_HINT: 'explicit-config' } })
	} finally { await rm(root, { recursive: true, force: true }) }
})

test('macOS GUI search path finds pnpm and local Claude installs without a login shell PATH', { skip: process.platform !== 'darwin' }, async () => {
	const root = await mkdtemp(join(tmpdir(), 'socratica-mac-path-'))
	try {
		await mkdir(join(root, 'Library/pnpm'), { recursive: true })
		await mkdir(join(root, '.claude/local'), { recursive: true })
		await writeFile(join(root, 'Library/pnpm/codex'), '#!/bin/sh\n', { mode: 0o700 })
		await writeFile(join(root, '.claude/local/claude'), '#!/bin/sh\n', { mode: 0o700 })
		const paths = await desktopSearchPath(root, { PATH: '/usr/bin:/bin:/usr/sbin:/sbin' })
		assert.equal(await findExecutable('codex', paths), join(root, 'Library/pnpm/codex'))
		assert.equal(await findExecutable('claude', paths), join(root, '.claude/local/claude'))
		assert.ok(paths.includes('/opt/local/bin'))
	} finally { await rm(root, { recursive: true, force: true }) }
})
