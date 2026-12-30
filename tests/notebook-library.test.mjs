import test from 'node:test'
import assert from 'node:assert/strict'
import { readLibrary, boardKey, conversationKey, LIBRARY_KEY } from '../client/notebooks/library.ts'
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
test('existing notebook catalogs retain their identity and isolated storage keys', () => {
 const store = storage()
 const a = { id: 'a', title: 'Electronics', createdAt: 1, pinned: true }
 const b = { id: 'b', title: 'Circuits', createdAt: 2, pinned: false }
 const catalog = { version: 1, notebooks: [a, b] }
 store.setItem(LIBRARY_KEY, JSON.stringify(catalog))
 assert.deepEqual(readLibrary(store), catalog)
 assert.notEqual(boardKey('a'), boardKey('b'))
 assert.notEqual(conversationKey('a'), conversationKey('b'))
 assert.notEqual(boardKey('a'), conversationKey('a'))
})
test('malformed and unsupported catalogs are preserved instead of overwritten', () => {
 for (const data of ['not JSON', 'null', '{"version":2,"notebooks":[]}', '{"version":1,"notebooks":[]}', JSON.stringify({version:1,notebooks:[{id:'a',title:'A',pinned:false,createdAt:1},{id:'a',title:'B',pinned:false,createdAt:2}]})]) {
  const store = storage()
  store.setItem(LIBRARY_KEY, data)
  assert.throws(() => readLibrary(store), /could not be read\. Your saved data has not been changed/)
  assert.equal(store.getItem(LIBRARY_KEY), data)
 }
})

test('first run still opens when persisting the new library fails', () => {
 const store = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError') } }
 const library = readLibrary(store)
 assert.equal(library.notebooks[0].id, 'legacy')
})
