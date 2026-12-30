import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { streamAntigravity } from '../scripts/desktop-antigravity.mjs'

test('Antigravity passes images over ACP, declines permissions, and streams only tutor messages', async t => {
	const cwd = await mkdtemp(join(tmpdir(), 'socratica-acy-'))
	t.after(() => rm(cwd, { recursive: true, force: true }))
	const cli = join(cwd, 'agy')
	await writeFile(cli, `#!${process.execPath}
const assert = require('node:assert/strict')
assert(process.argv.includes('--sandbox'))
assert(!process.argv.includes('--dangerously-skip-permissions'))
const send = data => console.log(JSON.stringify({jsonrpc:'2.0', ...data}))
let promptId
require('node:readline').createInterface({input:process.stdin}).on('line', line => {
	const {id,method,params,result} = JSON.parse(line)
	if (method === 'initialize') send({id,result:{protocolVersion:1, agentCapabilities:{promptCapabilities:{image:true}}}})
	if (method === 'session/new') {
		assert.deepEqual(params.mcpServers, [])
		send({id,result:{sessionId:'s',modes:{currentModeId:'default'}}})
	}
	if (method === 'session/set_mode') {
		assert.equal(params.modeId,'plan')
		send({id,result:{}})
	}
	if (method === 'session/prompt') {
		assert.deepEqual(params.prompt.at(-1), {type:'image',mimeType:'image/png',data:'aA=='})
		promptId=id
		send({id:98,method:'session/request_permission',params:{sessionId:'s'}})
	}
	if(id === 98) {
		assert.equal(result.outcome.outcome, 'cancelled')
		const chunk = (sessionId,sessionUpdate,text) => send({method:'session/update',params:{sessionId,update:{sessionUpdate,content:{type:'text',text}}}})
		chunk('s','agent_thought_chunk','ignore')
		chunk('other','agent_message_chunk','ignore')
		chunk('s','agent_message_chunk','{"actions":')
		chunk('s','agent_message_chunk','[]}')
		send({id:promptId,result:{stopReason:'end_turn'}})
	}
})`, { mode: 0o700 })
	const parts = []
	await streamAntigravity(cli, { cwd }, { system: 'Tutor', input: [
		{ type: 'text', text: 'Explain this diagram' }, { type: 'image', url: 'data:image/png;base64,aA==' },
	] }, AbortSignal.timeout(4000), text => parts.push(text))
	assert.deepEqual(parts, ['{"actions":', '[]}'])
})
