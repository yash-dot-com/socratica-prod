import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { test } from 'node:test'
import { CodexRpc, codexSignInCommand } from '../scripts/desktop-codex.mjs'

test('sign-in hands the complete allowed URL to the default browser as one argument', () => {
	const url = 'https://auth.openai.com/authorize?state=test&redirect_uri=http%3A%2F%2F127.0.0.1'
	assert.deepEqual(codexSignInCommand(url, 'win32', 'C:\\Windows'), [
		'C:\\Windows\\System32\\rundll32.exe', ['C:\\Windows\\System32\\url.dll,FileProtocolHandler', url],
	])
	assert.deepEqual(codexSignInCommand(url, 'darwin'), ['/usr/bin/open', [url]])
	for (const invalid of ['http://auth.openai.com/', 'https://example.org/', 'https://user@auth.openai.com/']) {
		assert.throws(() => codexSignInCommand(invalid, 'win32'), /supported OpenAI sign-in page/)
	}
})

const fixture = `
import { createInterface } from 'node:readline';
const send = value => console.log(JSON.stringify(value));
createInterface({ input: process.stdin }).on('line', line => {
 const { method, id, params } = JSON.parse(line);
 if (method !== 'turn/start') return;
 const { threadId } = params;
 send({ id, result: { turn: { id: 'turn' } } });
 const notify = (method, params) => send({ method, params: { threadId, ...params } });
 notify('item/started', { item: { type: 'agentMessage', phase: 'commentary', id: 'first' } });
 notify('item/agentMessage/delta', { itemId: 'first', delta: 'Discard this commentary' });
 notify('item/started', { item: { type: 'agentMessage', phase: 'final_answer', id: 'final' } });
 notify('item/agentMessage/delta', { itemId: 'final', delta: '{"actions":' });
 notify('item/agentMessage/delta', { itemId: 'final', delta: '[]}' });
 notify('item/completed', { item: { type: 'agentMessage', phase: 'final_answer', id: 'final', text: '{"actions":[]}' } });
 notify('turn/completed', { turn: { status: 'completed' } });
});
`

test('Codex only streams the response actions once and filters out CLI commentary', async () => {
	const child = spawn(process.execPath, ['--input-type=module', '-e', fixture], { stdio: ['pipe', 'pipe', 'ignore'] })
	const rpc = new CodexRpc(child)
	const parts = []
	try {
		await rpc.turn('thread', [], AbortSignal.timeout(3000), part => parts.push(part))
		assert.deepEqual(parts, ['{"actions":', '[]}'])
	} finally { const ended = once(child, 'exit'); rpc.close(); await ended }
})
