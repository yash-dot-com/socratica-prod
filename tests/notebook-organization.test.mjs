import test from 'node:test'
import assert from 'node:assert/strict'
import {
	ACTIVE_KEY, LIBRARY_KEY, applyLibraryChange, boardKey, conversationKey, readNotebookCatalog,
} from '../client/notebooks/library.ts'

function memory() {
	const values = new Map()
	return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
}

test('first visit stays empty; an existing board-only or chat-only installation is adopted', () => {
	const store = memory()
	assert.equal(readNotebookCatalog(store).notebooks.length, 0)
	assert.equal(readNotebookCatalog(store), readNotebookCatalog(store))
	assert.equal(store.getItem(LIBRARY_KEY), null)
	store.setItem('TLDRAW_DB_NAME_INDEX_v2', JSON.stringify(['TLDRAW_DOCUMENT_v2tldraw-agent-demo']))
	assert.equal(readNotebookCatalog(store).notebooks[0].id, 'legacy')
	const chats = memory()
	chats.setItem(conversationKey('legacy') + ':state', 'existing conversation')
	assert.equal(readNotebookCatalog(chats).notebooks[0].id, 'legacy')
	assert.equal(chats.getItem(conversationKey('legacy') + ':state'), 'existing conversation')
})

test('creating, organizing and restoring preserve notebook identity, board and chats', async () => {
	const store = memory()
	const run = change => applyLibraryChange(change, store)
	await run({ type: 'createFolder', id: 'physics', title: 'Physics' })
	await run({ type: 'createNotebook', id: 'project', title: '  Pendulum  ', folderId: 'physics' })
	await run({ type: 'createNotebook', id: 'project', title: 'Pendulum', folderId: 'physics' })
	const first = readNotebookCatalog(store).notebooks[0]
	assert.equal(first.title, 'Pendulum')
	assert.equal(first.folderId, 'physics')
	store.setItem(conversationKey(first.id) + ':state', 'original messages')
	const key = boardKey(first.id)
	await run({ type: 'renameNotebook', id: 'project', title: 'Oscillations' })
	await run({ type: 'pinNotebook', id: 'project', pinned: true })
	await run({ type: 'openNotebook', id: 'project' })
	assert.equal(store.getItem(ACTIVE_KEY), 'project')
	await run({ type: 'trashNotebook', id: 'project' })
	assert.ok(readNotebookCatalog(store).notebooks[0].trashedAt)
	await assert.rejects(run({ type: 'openNotebook', id: 'project' }))
	await run({ type: 'deleteFolder', id: 'physics' })
	const final = await run({ type: 'restoreNotebook', id: 'project' })
	assert.deepEqual(final.folders, [])
	assert.equal(final.notebooks.length, 1)
	const n = final.notebooks[0]
	assert.equal(n.title, 'Oscillations')
	assert.equal(n.pinned, true)
	assert.equal(n.trashedAt, undefined)
	assert.equal(n.folderId, null)
	assert.equal(n.createdAt, first.createdAt)
	assert.equal(key, boardKey(n.id))
	assert.equal(store.getItem(conversationKey(n.id) + ':state'), 'original messages')
})

test('invalid operations and quota failures preserve the committed notebook catalog', async () => {
	const store = memory()
	await applyLibraryChange({ type: 'createNotebook', id: 'one', title: 'Existing' }, store)
	const before = store.getItem(LIBRARY_KEY)
	await assert.rejects(applyLibraryChange({ type: 'moveNotebook', id: 'one', folderId: 'missing' }, store))
	await assert.rejects(applyLibraryChange({ type: 'renameNotebook', id: 'one', title: '  ' }, store))
	store.setItem = () => { throw new Error('quota exceeded') }
	await assert.rejects(applyLibraryChange({ type: 'renameNotebook', id: 'one', title: 'New' }, store))
	assert.equal(readNotebookCatalog(store).notebooks[0].title, 'Existing')
	assert.equal(store.getItem(LIBRARY_KEY), before)
})
