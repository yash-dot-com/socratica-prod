import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { EventEmitter, once } from 'node:events'
import { PassThrough } from 'node:stream'
import { test } from 'node:test'
import { CodexRpc } from '../scripts/desktop-codex.mjs'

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

test('Codex lists all visible model IDs once across CLI pages', async () => {
	const calls = []
	const rpc = Object.create(CodexRpc.prototype)
	rpc.call = async (method, params) => {
		calls.push([method, params])
		return params.cursor
			? { data: [{ model: 'one', displayName: 'One' }, { model: 'two' }], nextCursor: null }
			: { data: [{ model: 'one', displayName: 'One' }, { model: 'old', hidden: true }], nextCursor: 'next' }
	}
	assert.deepEqual(await rpc.models(), [{ id: 'one', label: 'One' }, { id: 'two', label: 'two' }])
	assert.deepEqual(calls, [null, 'next'].map(cursor => ['model/list', { cursor, includeHidden: false }]))
	rpc.call = async () => ({ data: [], nextCursor: 'same' })
	await assert.rejects(rpc.models(), /finish loading/)
})

function simulatedTurn(t) {
	t.mock.timers.enable({ apis: ['setTimeout'] })
	const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough() })
	const rpc = new CodexRpc(child)
	const calls = []
	rpc.call = async method => { calls.push(method); return { turn: { id: 'turn' } } }
	const controller = new AbortController()
	const parts = []
	const turn = rpc.turn('diagram', [], controller.signal, part => parts.push(part))
	const send = (method, params) => child.stdout.write(JSON.stringify({ method, params: { threadId: 'diagram', turnId: 'turn', ...params } }) + '\n')
	return { controller, turn, calls, parts, send }
}

test('a diagram can stream for six minutes as long as the turn makes progress', async t => {
	const { turn, calls, parts, send } = simulatedTurn(t)
	await Promise.resolve()
	send('item/started', { item: { id: 'answer', type: 'agentMessage' } })
	for (let i = 0; i < 6; i++) {
		t.mock.timers.tick(60_000)
		send('item/agentMessage/delta', { itemId: 'answer', delta: String(i) })
	}
	send('item/completed', { item: { id: 'answer', type: 'agentMessage', text: '012345' } })
	send('turn/completed', { turn: { status: 'completed' } })
	await turn
	assert.equal(parts.join(''), '012345')
	assert.deepEqual(calls, ['turn/start'])
	t.mock.timers.tick(600_000)
	assert.equal(calls.length, 1)
})

test('a stalled Codex turn times out once with a distinct error', async t => {
	const { turn, calls } = simulatedTurn(t)
	await Promise.resolve()
	t.mock.timers.tick(600_000)
	await assert.rejects(turn, /timed out/i)
	assert.deepEqual(calls, ['turn/start', 'turn/interrupt'])
})

test('manual cancellation during startup still interrupts Codex exactly once', async t => {
	const { controller, turn, calls } = simulatedTurn(t)
	controller.abort()
	await assert.rejects(turn, { name: 'AbortError' })
	t.mock.timers.tick(600_000)
	assert.deepEqual(calls, ['turn/start', 'turn/interrupt'])
})
