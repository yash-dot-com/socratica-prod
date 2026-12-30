import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
// Isolate storage behavior from the editor's reactive scheduling and DOM.
const source = readFileSync(new URL('../client/agent/managers/AgentAppPersistenceManager.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const exports = {}
class Base { constructor(app) { this.app = app; this.disposables = new Set() } dispose() { for (const fn of this.disposables) fn() } }
new Function('require', 'exports', js)((id) => {
 if (id === 'tldraw') return { react: () => () => {} }
 if (id === './BaseAgentAppManager') return { BaseAgentAppManager: Base }
 throw new Error(`Unexpected dependency ${id}`)
}, exports)
const { AgentAppPersistenceManager } = exports
function setup(prefix = 'notebook-a') {
 const values = new Map()
 globalThis.localStorage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
 const errors = []
 let state = { chatHistory: ['first message'] }
 const agent = { id: 'agent-1', serializeState: () => state, loadState: (value) => { state = value } }
 const app = { options: { persistenceKey: prefix, onError: (error) => errors.push(error) }, agents: { getAgents: () => [agent], createAgent: () => agent } }
 return { values, errors, app, manager: new AgentAppPersistenceManager(app), change: (value) => { state = value } }
}
test('different notebooks do not overwrite each other’s conversation', () => {
 const { manager, app, values } = setup()
 manager.flush()
 const other = new AgentAppPersistenceManager({ ...app, options: { ...app.options, persistenceKey:'notebook-b' } })
 other.flush()
 assert.ok(values.has('notebook-a:state'))
 assert.ok(values.has('notebook-b:state'))
})
test('navigation flush captures updates before the reactive autosave runs', () => {
 const { manager, change, values } = setup()
 manager.flush()
 change({chatHistory:['first message', 'latest message']})
 manager.flush()
 assert.deepEqual(JSON.parse(values.get('notebook-a:state')).agents['agent-1'].chatHistory, ['first message', 'latest message'])
})
test('navigation flush throws when storage is full', () => {
 const { manager } = setup()
 localStorage.setItem = () => { throw new Error('QuotaExceededError') }
 assert.throws(() => manager.flush(), /QuotaExceededError/)
})
test('corrupt conversation cannot be replaced by an empty conversation', () => {
 for (const corrupt of ['bad JSON', 'null', '{"agents":[]}']) {
  const { manager, values, errors } = setup()
  values.set('notebook-a:state', corrupt)
  manager.loadState()
  assert.throws(() => manager.flush())
  manager.dispose()
  assert.equal(values.get('notebook-a:state'), corrupt)
  assert.equal(errors.length, 1)
 }
})
test('legacy conversation prefix stays backward compatible', () => {
 const { app, values } = setup()
 delete app.options.persistenceKey
 new AgentAppPersistenceManager(app).flush()
 assert.ok(values.has('tldraw-agent-app:state'))
})

test('a switch and subsequent disposal write an unchanged transcript only once', () => {
 const { manager, change } = setup()
 let writes = 0
 localStorage.setItem = () => { writes++ }
 manager.flush()
 manager.flush()
 assert.equal(writes, 1)
 change({ chatHistory: ['new message'] })
 manager.flush()
 manager.dispose()
 assert.equal(writes, 2)
})
