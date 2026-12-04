import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { streamClaude } from '../scripts/desktop-claude.mjs'
import { createDesktopTutorHandler } from '../scripts/desktop-tutor.mjs'

// Run the fake CLI as a native Node child so its argv, pipes, exit and cancellation
// behave the same on Windows, where the OS does not execute shebang scripts.
function fixtureCli(t, cwd) {
	const cli = join(cwd, 'claude.cjs')
	const spawn = childProcess.spawn
	const launch = t.mock.method(childProcess, 'spawn', (binary, args, options) => {
		assert.equal(binary, cli)
		return spawn(process.execPath, [cli, ...args], options)
	})
	syncBuiltinESMExports()
	t.after(() => { launch.mock.restore(); syncBuiltinESMExports() })
	return cli
}

test('Claude Code gets the transcript and image through stdin and streams its answer once', async (t) => {
	const cwd = await mkdtemp(join(tmpdir(), 'claude-cli-test-'))
	t.after(() => rm(cwd, { force: true, recursive: true }))
	const cli = fixtureCli(t, cwd)
	await writeFile(cli, `
const assert = require('node:assert/strict')
const args = process.argv.slice(2)
assert(args.includes('--bare'))
assert(args.includes('--no-session-persistence'))
assert(args.includes('--strict-mcp-config'))
assert.equal(args[args.indexOf('--tools') + 1], '')
assert(!args.includes('test-key'))
assert.equal(process.env.ANTHROPIC_API_KEY, 'test-key')
let body = ''
process.stdin.on('data', chunk => body += chunk)
process.stdin.on('end', () => {
  const content = JSON.parse(body).message.content
  assert.deepEqual(content, [
    { type: 'text', text: 'user: Explain this' },
    { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'aA==' } },
  ])
  const event = delta => console.log(JSON.stringify({type: 'stream_event', event: {type: 'content_block_delta', delta}}))
  event({type: 'thinking_delta', thinking: 'ignore'})
  event({type: 'text_delta', text: '{"actions":'})
  event({type: 'text_delta', text: '[]}'})
  console.log(JSON.stringify({type: 'result', subtype: 'success', result: '{"actions":[]}'}))
})
`)
	const parts = []
	await streamClaude(cli, { cwd, env: { ANTHROPIC_API_KEY: 'test-key' } }, { system: 'Tutor', input: [
		{ type: 'text', text: 'user: Explain this' },
		{ type: 'image', url: 'data:image/png;base64,aA==' },
		{ type: 'image', url: 'https://example.test/image.png' },
	] }, AbortSignal.timeout(3000), part => parts.push(part))
	assert.deepEqual(parts, ['{"actions":', '[]}'])
})

test('Claude search allows WebSearch alone and keeps pre-search prose out of the tutor reply', async (t) => {
	const cwd = await mkdtemp(join(tmpdir(), 'claude-search-test-'))
	t.after(() => rm(cwd, { force: true, recursive: true }))
	const cli = fixtureCli(t, cwd)
	await writeFile(cli, `
const assert = require('node:assert/strict')
const args = process.argv.slice(2)
assert.equal(args[args.indexOf('--tools') + 1], 'WebSearch')
assert.equal(args[args.indexOf('--allowedTools') + 1], 'WebSearch')
process.stdin.resume()
process.stdin.on('end', () => {
  const send = data => console.log(JSON.stringify(data))
  send({type:'stream_event',event:{type:'content_block_delta',delta:{type:'text_delta',text:'Searching...'}}})
  send({type:'user',tool_use_result:{content:[{content:[{title:'Source',url:'https://example.org/'}]}]}})
  send({type:'result',subtype:'success',result:'{"actions":[]}'})
})
`)
	const text = [], sources = []
	await streamClaude(cli, { cwd }, { webSearch: true, system: 'Tutor', input: [] }, AbortSignal.timeout(3000),
		delta => text.push(delta), source => sources.push(source))
	assert.deepEqual(text, ['{"actions":[]}'])
	assert.deepEqual(sources, [{ url: 'https://example.org/', title: 'Source' }])
})

test('the private tutor endpoint authorizes and routes only supported providers', async (t) => {
	const calls = []
	const tutor = provider => ({ tutor(body, _signal, emit) { calls.push(body.provider); emit(provider) } })
	const connections = {}
	const handler = createDesktopTutorHandler('test-token', { codex: tutor('Codex'), claude: tutor('Claude') }, { read: () => connections })
	const server = createServer((req, res) => handler(req, res, () => res.writeHead(404).end()))
	server.listen(0, '127.0.0.1')
	await once(server, 'listening')
	t.after(() => { server.closeAllConnections(); server.close() })
	const post = (provider, token) => fetch(`http://127.0.0.1:${server.address().port}/private/desktop-tutor`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
		body: JSON.stringify({ provider, system: 'Tutor', input: [] }),
	})
	assert.equal((await post('codex', 'incorrect')).status, 403)
	assert.equal((await (await post('constructor', 'test-token')).json()).error, 'Choose a supported local tutor.')
	assert.equal((await (await post('codex', 'test-token')).json()).text, 'Codex')
	assert.equal((await (await post('claude-code', 'test-token')).json()).text, 'Claude')
	connections.codex = connections.claude = false
	for (const provider of ['codex', 'claude-code']) {
		assert.match((await (await post(provider, 'test-token')).json()).error, /disconnected/)
	}
	assert.deepEqual(calls, ['codex', 'claude-code'])
})
