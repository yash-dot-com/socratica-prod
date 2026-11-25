import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { runLocalMcp } from '../scripts/local-mcp.mjs'

const fixture = { command: process.execPath, args: [fileURLToPath(new URL('./fixtures/local-mcp-server.mjs', import.meta.url))] }

test('local MCP initializes over stdio, discovers tools and preserves Unicode tool output', async () => {
	const list = await runLocalMcp(fixture, 'tools/list', {})
	assert.deepEqual(list.tools, [{ name: 'echo', inputSchema: { type: 'object' } }])
	const result = await runLocalMcp(fixture, 'tools/call', { name: 'echo', arguments: { text: 'नमस्ते ∑' } })
	assert.deepEqual(result.content, [{ type: 'text', text: 'नमस्ते ∑' }])
	assert.equal(result.providerKeyInherited, false)
})

test('local MCP rejects relative commands and aborts cancelled tools', async () => {
	await assert.rejects(runLocalMcp({ command: 'untrusted', args: [] }, 'tools/list', {}), /absolute command path/)
	const controller = new AbortController()
	const pending = runLocalMcp({ command: process.execPath, args: ['-e', 'setInterval(() => {}, 1000)'] }, 'tools/list', {}, controller.signal)
	controller.abort()
	await assert.rejects(pending, /cancelled/)
})
