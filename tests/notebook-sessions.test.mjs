import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'
import { conversationKey } from '../client/notebooks/library.ts'

const source = readFileSync(new URL('../client/notebooks/sessions.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const exports = {}
new Function('require', 'exports', js)((id) => {
	if (id === './library') return { conversationKey }
	throw new Error(`Unexpected dependency ${id}`)
}, exports)
const { changeSession, INITIAL_SESSION, readSessions, sessionKey, SESSIONS_KEY, sessionsForNotebook } = exports

function storage() {
	const values = new Map()
	return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) }
}

const session = (notebookId, id = INITIAL_SESSION, title = '') => ({ notebookId, id, title, openedAt: 100 })

test('chat actions preserve the board, fork independently, restore archived chats, and delete only the chosen conversation', () => {
	const store = storage()
	const board = { id: 'physics' }
	const key = sessionKey(board.id, INITIAL_SESSION)
	const snapshot = '{"agents":{"learner":{"chatHistory":["one"]}}}'
	store.setItem(key + ':state', snapshot)
	store.setItem('socratica:notebook:physics', 'unchanged drawing')
	const apply = (id, action) => changeSession(store, board, id, 'Chat', action)
	assert.equal(apply(INITIAL_SESSION, { action: 'rename', title: ' Wheel lesson ' }).active.title, 'Wheel lesson')
	assert.equal(apply(INITIAL_SESSION, { action: 'pin' }).active.pinned, true)
	const fork = apply(INITIAL_SESSION, { action: 'fork', title: 'Wheel lesson', snapshot }).active
	const forkKey = sessionKey(board.id, fork.id)
	assert.equal(fork.title, 'Fork of Wheel lesson')
	assert.equal(store.getItem(forkKey + ':state'), snapshot)
	store.setItem(forkKey + ':state', 'fork messages')
	assert.equal(apply(fork.id, { action: 'archive' }).active.id, INITIAL_SESSION)
	assert.equal(apply(INITIAL_SESSION, { action: 'open', id: fork.id }).active.archived, true)
	assert.equal(apply(fork.id, { action: 'restore' }).active.archived, false)
	const next = apply(fork.id, { action: 'delete' })
	assert.equal(next.active.id, INITIAL_SESSION)
	assert.equal(store.getItem(forkKey + ':state'), null)
	assert.equal(store.getItem(key + ':state'), snapshot)
	assert.equal(store.getItem('socratica:notebook:physics'), 'unchanged drawing')
	apply(INITIAL_SESSION, { action: 'delete' })
	assert.equal(store.getItem(key + ':state'), null)
	assert.ok(sessionsForNotebook(readSessions(store), board).every(s => s.id !== INITIAL_SESSION && s.id !== fork.id))
})

test('first sessions reuse existing conversation keys without rewriting history', () => {
	const store = storage()
	for (const notebookId of ['legacy', 'circuits']) {
		const key = `${conversationKey(notebookId)}:state`
		store.setItem(key, 'existing conversation')
		const [initial] = sessionsForNotebook(readSessions(store), { id: notebookId })
		assert.equal(initial.id, INITIAL_SESSION)
		assert.equal(`${sessionKey(notebookId, initial.id)}:state`, key)
		assert.equal(store.getItem(key), 'existing conversation')
	}
})

test('sessions have separate conversation keys and restore the last selection for each notebook', () => {
	const store = storage()
	const first = session('physics')
	const second = { ...session('physics', '15cba4b9-cc3b-4f80-86e2-235f86cd29e2'), openedAt: 200 }
	const third = session('history', 'dd7ae38a-4cac-42a4-8406-c0d6f2cba8a0')
	store.setItem(SESSIONS_KEY, JSON.stringify({ version: 1, sessions: [first, third, second] }))
	const saved = readSessions(store)
	assert.equal(sessionsForNotebook(saved, { id: 'physics' })[0].id, second.id)
	assert.equal(sessionsForNotebook(saved, { id: 'history' })[0].id, third.id)
	assert.equal(new Set(saved.map(({ notebookId, id }) => sessionKey(notebookId, id))).size, 3)
})

test('malformed and newer catalogs are not overwritten', () => {
	for (const malformed of ['not JSON', 'null', '{"version":2,"sessions":[]}',
		JSON.stringify({ version: 1, sessions: [session('bio'), session('bio')] })]) {
		const store = storage()
		store.setItem(SESSIONS_KEY, malformed)
		assert.throws(() => readSessions(store), /saved conversations have not been changed/)
		assert.equal(store.getItem(SESSIONS_KEY), malformed)
	}
})
