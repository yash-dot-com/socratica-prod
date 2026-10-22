import test from 'node:test'
import assert from 'node:assert/strict'
import { readLibrary, updateLibrary, boardKey, conversationKey, LIBRARY_KEY } from '../client/notebooks/library.ts'
function storage() {
 const values = new Map()
 return { values, getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
}
test('adopts original board and conversation without copying or clearing data', () => {
 const store = storage()
 store.setItem('tldraw-agent-app:state', 'original conversation')
 const library = readLibrary(store)
 assert.equal(library.notebooks[0].id, 'legacy')
 assert.equal(boardKey('legacy'), 'tldraw-agent-demo')
 assert.equal(conversationKey('legacy'), 'tldraw-agent-app')
 assert.equal(store.getItem('tldraw-agent-app:state'), 'original conversation')
 assert.deepEqual(readLibrary(store), library)
})
test('create, rename, pin and reload preserve notebook identity and isolated keys', () => {
 const store = storage()
 readLibrary(store)
 const a = { id: 'a', title: 'Circuits', createdAt: 1, pinned: false }
 updateLibrary(store, (items) => [a, ...items])
 updateLibrary(store, (items) => items.map((n) => n.id === 'a' ? { ...n, title: 'Electronics', pinned: true } : n))
 const saved = readLibrary(store).notebooks.find((n) => n.id === 'a')
 assert.deepEqual(saved, { ...a, title: 'Electronics', pinned: true })
 assert.notEqual(boardKey('a'), boardKey('b'))
 assert.notEqual(conversationKey('a'), conversationKey('b'))
 assert.notEqual(boardKey('a'), conversationKey('a'))
})
test('catalog edits preserve other tabs’ saved notebooks', () => {
 const store = storage()
 readLibrary(store)
 const a = { id: 'a', title: 'A', createdAt: 1, pinned: false }
 const b = { id: 'b', title: 'B', createdAt: 2, pinned: false }
 updateLibrary(store, (items) => [a, ...items])
 updateLibrary(store, (items) => [b, ...items])
 assert.deepEqual(readLibrary(store).notebooks.map((n) => n.id), ['b', 'a', 'legacy'])
})
test('malformed and unsupported catalogs are preserved instead of overwritten', () => {
 for (const data of ['not JSON', 'null', '{"version":2,"notebooks":[]}', '{"version":1,"notebooks":[]}', JSON.stringify({version:1,notebooks:[{id:'a',title:'A',pinned:false,createdAt:1},{id:'a',title:'B',pinned:false,createdAt:2}]})]) {
  const store = storage()
  store.setItem(LIBRARY_KEY, data)
  assert.throws(() => readLibrary(store))
  assert.equal(store.getItem(LIBRARY_KEY), data)
 }
})
test('storage quota failures leave the saved library unchanged', () => {
 const store = storage()
 readLibrary(store)
 const previous = store.getItem(LIBRARY_KEY)
 store.setItem = () => { throw new Error('QuotaExceededError') }
 assert.throws(() => updateLibrary(store, (items) => items.map((n) => ({...n, pinned:true}))), /QuotaExceededError/)
 assert.equal(store.getItem(LIBRARY_KEY), previous)
})
