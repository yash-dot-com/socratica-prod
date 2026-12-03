export const LIBRARY_KEY = 'socratica:notebooks:v1'
export const ACTIVE_KEY = 'socratica:active-notebook'
const catalogEvent = 'socratica:notebook-catalog-changed'

export interface Notebook {
	id: string
	title: string
	pinned: boolean
	createdAt: number
	folderId?: string | null
	openedAt?: number
	trashedAt?: number
}

export interface NotebookFolder { id: string; title: string; createdAt: number }
export interface NotebookLibrary { version: 1; notebooks: Notebook[]; folders?: NotebookFolder[] }
export interface NotebookCatalog extends NotebookLibrary { folders: NotebookFolder[] }
type StorageAdapter = Pick<Storage, 'getItem' | 'setItem'>

export type LibraryChange =
	| { type: 'createNotebook' | 'createFolder'; id: string; title: string; folderId?: string | null }
	| { type: 'renameNotebook' | 'renameFolder'; id: string; title: string }
	| { type: 'moveNotebook'; id: string; folderId: string | null }
	| { type: 'pinNotebook'; id: string; pinned: boolean }
	| { type: 'openNotebook' | 'trashNotebook' | 'restoreNotebook' | 'deleteFolder'; id: string }

export function boardKey(id: string) {
	return id === 'legacy' ? 'tldraw-agent-demo' : `socratica:notebook:${id}`
}

export function conversationKey(id: string) {
	return id === 'legacy' ? 'tldraw-agent-app' : `socratica:notebook:${id}:agents`
}

function hasText(value: unknown): value is string {
	return typeof value === 'string' && value.trim().length > 0
}

function validTime(value: unknown) {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function hasIdentity(value: unknown): value is NotebookFolder {
	if (!value || typeof value !== 'object') return false
	const item = value as Partial<NotebookFolder>
	return hasText(item.id) && hasText(item.title) && validTime(item.createdAt)
}

function uniqueIds(items: NotebookFolder[]) {
	return new Set(items.map(item => item.id)).size === items.length
}

function parseLibrary(raw: string): NotebookLibrary {
	const data = JSON.parse(raw) as NotebookLibrary | null
	const folders = data?.folders ?? []
	if (!data || data.version !== 1 || !Array.isArray(data.notebooks) ||
		(!data.notebooks.length && data.folders === undefined) ||
		(data.folders !== undefined && !Array.isArray(data.folders)) ||
		!folders.every(hasIdentity) || !uniqueIds(folders) ||
		!data.notebooks.every(n => hasIdentity(n) && typeof n.pinned === 'boolean' &&
			(n.folderId == null || folders.some(f => f.id === n.folderId)) &&
			(n.openedAt === undefined || validTime(n.openedAt)) &&
			(n.trashedAt === undefined || validTime(n.trashedAt))) ||
		!uniqueIds(data.notebooks)) {
		throw new Error('The notebook library could not be read. Your saved data has not been changed.')
	}
	return data
}

// Direct entries from earlier releases still open the original board and chat.
export function readLibrary(storage: StorageAdapter): NotebookLibrary {
	const raw = storage.getItem(LIBRARY_KEY)
	if (raw !== null) return parseLibrary(raw)
	const initial: NotebookLibrary = { version: 1, notebooks: [
		{ id: 'legacy', title: 'My first notebook', pinned: false, createdAt: Date.now() },
	] }
	storage.setItem(LIBRARY_KEY, JSON.stringify(initial))
	return initial
}

const catalogs = new WeakMap<StorageAdapter, { raw: string | null; value: NotebookCatalog }>()

function hasLegacyBoard(storage: StorageAdapter) {
	if (storage.getItem(`${conversationKey('legacy')}:state`) !== null || storage.getItem(ACTIVE_KEY) === 'legacy') return true
	const known = storage.getItem('TLDRAW_DB_NAME_INDEX_v2')
	if (!known) return false
	try { return (JSON.parse(known) as unknown[]).includes('TLDRAW_DOCUMENT_v2' + boardKey('legacy')) }
	catch { return false }
}

export function readNotebookCatalog(storage: StorageAdapter = localStorage): NotebookCatalog {
	let raw = storage.getItem(LIBRARY_KEY)
	if (raw === null && hasLegacyBoard(storage)) {
		readLibrary(storage)
		raw = storage.getItem(LIBRARY_KEY)
	}
	const previous = catalogs.get(storage)
	if (previous && previous.raw === raw) return previous.value
	const parsed = raw === null ? { version: 1 as const, notebooks: [] } : parseLibrary(raw)
	const value: NotebookCatalog = { ...parsed, folders: parsed.folders ?? [] }
	catalogs.set(storage, { raw, value })
	return value
}

export function subscribeNotebookCatalog(listener: () => void) {
	const onStorage = (event: StorageEvent) => {
		if (event.key === LIBRARY_KEY || event.key === null) listener()
	}
	window.addEventListener('storage', onStorage)
	window.addEventListener(catalogEvent, listener)
	return () => {
		window.removeEventListener('storage', onStorage)
		window.removeEventListener(catalogEvent, listener)
	}
}

function nameOf(title: string) {
	const name = title.trim()
	if (!name) throw new Error('Enter a name.')
	if (name.length > 120) throw new Error('Use a name of 120 characters or fewer.')
	return name
}

export async function applyLibraryChange(change: LibraryChange, storage: StorageAdapter = localStorage): Promise<NotebookCatalog> {
	function commit() {
		const saved = readNotebookCatalog(storage)
		// Copy the metadata arrays before changing them. If storage is full the visible catalog stays intact.
		const notebooks = saved.notebooks.map(n => ({ ...n }))
		const folders = saved.folders.map(f => ({ ...f }))
		const notebook = notebooks.find(n => n.id === change.id)
		const folder = folders.find(f => f.id === change.id)
		const requireFolder = (id: string | null | undefined) => {
			if (id != null && !folders.some(f => f.id === id)) throw new Error('This folder no longer exists.')
		}
		if (!hasText(change.id)) throw new Error('This item needs a valid identifier.')
		switch (change.type) {
			case 'createNotebook':
			case 'createFolder': {
				const title = nameOf(change.title)
				const isFolder = change.type === 'createFolder'
				const existing = isFolder ? folder : notebook
				if (existing?.title === title) return saved
				if (existing || change.id === 'legacy') throw new Error('This identifier is already in use.')
				if (isFolder) folders.push({ id: change.id, title, createdAt: Date.now() })
				else {
					requireFolder(change.folderId)
					notebooks.push({ id: change.id, title, createdAt: Date.now(), pinned: false, folderId: change.folderId ?? null })
				}
				break
			}
			case 'renameFolder':
			case 'deleteFolder':
				if (!folder) throw new Error('This folder no longer exists.')
				if (change.type === 'renameFolder') folder.title = nameOf(change.title)
				else {
					folders.splice(folders.indexOf(folder), 1)
					for (const n of notebooks) if (n.folderId === change.id) n.folderId = null
				}
				break
			default:
				if (!notebook || (notebook.trashedAt !== undefined && change.type !== 'restoreNotebook' && change.type !== 'trashNotebook')) {
					throw new Error('This notebook is no longer available.')
				}
				switch (change.type) {
					case 'renameNotebook': notebook.title = nameOf(change.title); break
					case 'pinNotebook': notebook.pinned = change.pinned; break
					case 'moveNotebook': requireFolder(change.folderId); notebook.folderId = change.folderId; break
					case 'openNotebook': notebook.openedAt = Date.now(); break
					case 'trashNotebook': notebook.trashedAt ??= Date.now(); break
					case 'restoreNotebook': delete notebook.trashedAt; break
				}
		}
		storage.setItem(LIBRARY_KEY, JSON.stringify({ version: 1, notebooks, folders }))
		if (change.type === 'openNotebook') {
			try { storage.setItem(ACTIVE_KEY, change.id) } catch { /* The catalog already records the last-opened time. */ }
		}
		const result = readNotebookCatalog(storage)
		if (typeof window !== 'undefined') window.dispatchEvent(new Event(catalogEvent))
		return result
	}
	if (globalThis.navigator?.locks) return navigator.locks.request(LIBRARY_KEY, commit)
	return commit()
}

