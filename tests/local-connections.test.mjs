import assert from 'node:assert/strict'
import { once } from 'node:events'
import { access, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createMcpServerStore, discoverMcpServers } from '../scripts/desktop-discovery.mjs'
import { createCliConnectionStore } from '../scripts/desktop-settings.mjs'
import { createLocalConnections } from '../scripts/vite-local-connections.mjs'
import { desktopTutorDev } from '../scripts/vite-desktop-tutor.mjs'

async function openConnections(t, options) {
	let middleware
	const server = createServer((req, res) => void middleware(req, res, () => res.writeHead(404).end()))
	server.listen(0, '127.0.0.1')
	await once(server, 'listening')
	t.after(() => new Promise(resolve => server.close(resolve)))
	const origin = `http://127.0.0.1:${server.address().port}`
	middleware = createLocalConnections({ origin, getKeys: () => ({}), getServers: () => ({}), ...options })
	return async (path, payload, headers) => {
		const response = await fetch(`${origin}/api/local-connections/${path}`, {
			method: payload === undefined ? 'GET' : 'POST',
			headers: { 'x-socratica-local': '1', ...(payload !== undefined && { origin, 'Content-Type': 'application/json' }), ...headers },
			body: payload === undefined ? undefined : JSON.stringify(payload),
		})
		return { status: response.status, body: await response.json() }
	}
}

test('desktop dev uses its configured loopback port for the panel and tutor callbacks', async t => {
	const { plugin, vars } = desktopTutorDev()
	const handlers = []
	const server = createServer((req, res) => {
		let i = 0
		function next() {
			if (i === handlers.length) { res.writeHead(204).end(); return }
			return handlers[i++](req, res, next)
		}
		void next()
	})
	server.listen(0, '127.0.0.1')
	await once(server, 'listening')
	t.after(() => new Promise(resolve => server.close(resolve)))
	const port = server.address().port
	const origin = 'http://127.0.0.1:' + port
	assert.deepEqual(plugin.config({ server: { port } }, {}), { server: { host: '127.0.0.1', port, strictPort: true } })
	assert.equal(vars.DESKTOP_TUTOR_DEV_ORIGIN, origin)
	plugin.configureServer({ middlewares: { use: fn => handlers.push(fn) } })
	const stream = await fetch(origin + '/stream', { method: 'POST', headers: { origin } })
	assert.equal(stream.status, 204)
	const status = await fetch(origin + '/api/local-connections/status?quick=1', { headers: { 'x-socratica-local': '1', origin } })
	assert.equal(status.status, 200)
	assert.equal(typeof (await status.json()).canSaveKeys, 'boolean')
	assert.deepEqual(plugin.config({ preview: { port } }, { isPreview: true }), { preview: { host: '127.0.0.1', port, strictPort: true } })
})

test('quick status skips discovery but distinguishes available runtimes and installed CLIs without sending keys', async t => {
	let discovery = 0
	let signedIn = false
	const request = await openConnections(t, {
		codex: {
			installed: async () => true, account: async () => ({ signedIn, usesChatGpt: signedIn }),
			signIn: async () => { signedIn = true },
		},
		claude: { installed: async () => false },
		getKeys: () => ({ ANTHROPIC_API_KEY: 'fixture-placeholder', VOICE_STT_PROVIDER: 'gnani' }),
		getServers: () => { discovery++; throw new SyntaxError('private configuration text') },
	})
	const quick = await request('status?quick=1')
	assert.equal(quick.status, 200)
	assert.equal(discovery, 0)
	assert.deepEqual(quick.body.localTutors, { codex: true, claude: true, hasCodex: true, hasClaude: false })
	assert.equal(quick.body.providers.anthropic, true)
	assert.deepEqual(quick.body.missingSpeech, ['gnani', 'sarvam'])
	assert.doesNotMatch(JSON.stringify(quick.body), /fixture-placeholder/)
	const status = await request('status')
	assert.equal(status.status, 200)
	assert.equal(discovery, 1)
	assert.match(status.body.serverError, /refresh servers/)
	assert.doesNotMatch(JSON.stringify(status.body), /private configuration text/)
	assert.deepEqual((await request('codex')).body, { signedIn: false, usesChatGpt: false })
	assert.deepEqual((await request('codex/sign-in', {})).body, { opened: true })
	assert.deepEqual((await request('codex')).body, { signedIn: true, usesChatGpt: true })
	assert.equal((await request('status?quick=1', undefined, { 'sec-fetch-site': 'cross-site' })).status, 403)
})

test('CLI access persists independently for each tutor without changing installation status', async t => {
	const root = await mkdtemp(join(tmpdir(), 'socratica-cli-settings-'))
	t.after(() => rm(root, { recursive: true, force: true }))
	const options = { codex: { installed: () => true }, claude: { installed: () => true } }
	const request = await openConnections(t, { ...options, cliConnections: createCliConnectionStore(root) })
	const set = (provider, connected) => request('cli', { provider, connected })
	assert.equal((await set('unknown', false)).status, 422)
	await Promise.all([set('codex', false), set('claude', false)])
	const reopened = await openConnections(t, { ...options, cliConnections: createCliConnectionStore(root) })
	const status = (await reopened('status?quick=1')).body
	assert.deepEqual(status.cliConnections, { codex: false, claude: false })
	assert.equal(status.localTutors.hasCodex, true)
	assert.deepEqual((await set('codex', true)).body, { codex: true, claude: false })
})

test('desktop saves one trusted stdio server without starting it, then lists and runs only on request', async t => {
	const root = await mkdtemp(join(tmpdir(), 'socratica-connections-'))
	t.after(() => rm(root, { recursive: true, force: true }))
	const marker = join(root, 'started')
	const script = join(root, 'server.mjs')
	await writeFile(script, [
		"import { writeFileSync } from 'node:fs'",
		`writeFileSync(${JSON.stringify(marker)}, 'started')`,
		`await import(${JSON.stringify(new URL('./fixtures/local-mcp-server.mjs', import.meta.url).href)})`,
	].join('\n'))
	const paths = [root]
	const addServer = createMcpServerStore(root, { searchPath: () => paths })
	const request = await openConnections(t, {
		addServer,
		getKeys: () => ({ ANTHROPIC_API_KEY: 'fixture-placeholder' }),
		getServers: () => discoverMcpServers(root, { home: root, paths, env: {} }),
	})
	const trusted = { trusted: true, name: 'Fixture', command: process.execPath, args: [script] }
	const config = JSON.stringify({ mcpServers: { 'Fixture JSON': { type: 'stdio', command: process.execPath, args: [script], cwd: root } } })
	assert.equal((await request('servers', { ...trusted, trusted: false })).status, 422)
	assert.equal((await request('servers', trusted, { origin: 'https://example.test' })).status, 403)
	assert.deepEqual(await request('servers', trusted), { status: 200, body: { name: 'Fixture' } })
	assert.deepEqual(await request('servers', { trusted: true, config }), { status: 200, body: { name: 'Fixture JSON' } })
	assert.equal((await request('servers', trusted)).status, 422)
	assert.deepEqual((await request('status')).body.servers, ['Fixture', 'Fixture JSON'])
	assert.equal((await stat(join(root, 'mcp.json'))).mode & 0o777, 0o600)
	assert.equal(JSON.parse(await readFile(join(root, 'mcp.json'), 'utf8')).mcpServers['Fixture JSON'].cwd, root)
	await assert.rejects(access(marker), { code: 'ENOENT' })
	assert.deepEqual((await request('mcp', { action: 'list', server: 'Fixture JSON' })).body, {
		tools: [{ name: 'echo', inputSchema: { type: 'object' } }], hasMore: false,
	})
	await access(marker)
	const result = await request('mcp', { action: 'call', server: 'Fixture JSON', tool: 'echo', args: { text: 'A local result' } })
	assert.deepEqual(result.body.result, { content: [{ type: 'text', text: 'A local result' }], providerKeyInherited: false })
	assert.equal((await request('mcp', { action: 'list', server: 'missing' })).status, 422)
})

test('server registration rejects remote URLs, credentials, malformed JSON, multiple servers and command launchers', async t => {
	const root = await mkdtemp(join(tmpdir(), 'socratica-reject-connections-'))
	t.after(() => rm(root, { recursive: true, force: true }))
	const add = createMcpServerStore(root, { searchPath: () => ['/usr/bin', '/bin'] })
	const post = input => add({ trusted: true, ...input })
	await assert.rejects(post({ config: '{"mcpServers":{"x":{"type":"http","url":"https://example.test"}}}' }), /Only installed local stdio/)
	await assert.rejects(post({ config: '{"mcpServers":{"one":{},"two":{}}}' }), /exactly one/)
	await assert.rejects(post({ config: '{"mcpServers":{"one":{"auth":"fixture-placeholder"}}' }), error =>
		error.message === 'Paste valid JSON for one MCP server.')
	await assert.rejects(post({ config: '{"one":{"command":"node","env":{"TOKEN":"fixture-placeholder"}}}' }), error =>
		/needs credentials/.test(error.message) && !/fixture-placeholder/.test(error.message))
	await assert.rejects(post({ name: 'shell', command: '/bin/sh', args: ['-c', 'exit 0'] }), /not a shell or a package launcher/)
	await assert.rejects(post({ name: 'bash', command: 'bash', args: ['-c', 'exit 0'] }), /not a shell or a package launcher/)
	await assert.rejects(post({ name: 'inline', command: process.execPath, args: ['-e', 'true'] }), /full path to an installed server script/)
	await assert.rejects(post({ name: 'missing', command: 'no-such-socratica-test-binary' }), /Executable not found/)
	await assert.rejects(access(join(root, 'mcp.json')), { code: 'ENOENT' })
})
