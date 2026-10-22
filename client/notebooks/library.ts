export const LIBRARY_KEY = 'socratica:notebooks:v1'
export const ACTIVE_KEY = 'socratica:active-notebook'
export interface Notebook {
	id: string
	title: string
	pinned: boolean
	createdAt: number
}
export interface NotebookLibrary { version: 1; notebooks: Notebook[] }
type StorageAdapter = Pick<Storage, 'getItem' | 'setItem'>

export function boardKey(id: string) {
	return id === 'legacy' ? 'tldraw-agent-demo' : `socratica:notebook:${id}`
}
export function conversationKey(id: string) {
	return id === 'legacy' ? 'tldraw-agent-app' : `socratica:notebook:${id}:agents`
}
export function readLibrary(storage: StorageAdapter): NotebookLibrary {
	const saved = storage.getItem(LIBRARY_KEY)
	if (saved === null) {
		const library: NotebookLibrary = { version: 1, notebooks: [
			{ id: 'legacy', title: 'My first notebook', pinned: false, createdAt: Date.now() },
		] }
		storage.setItem(LIBRARY_KEY, JSON.stringify(library))
		return library
	}
	const library = JSON.parse(saved) as NotebookLibrary
	if (library.version !== 1 || !Array.isArray(library.notebooks) || !library.notebooks.length ||
		library.notebooks.some((n) => !n || typeof n.id !== 'string' || !n.id ||
			typeof n.title !== 'string' || !n.title.trim() || typeof n.pinned !== 'boolean' ||
			!Number.isFinite(n.createdAt)) ||
		new Set(library.notebooks.map((n) => n.id)).size !== library.notebooks.length) {
		throw new Error('The notebook library could not be read. Your saved data has not been changed.')
	}
	return library
}
/** Read the latest catalog before every edit, including changes from other tabs. */
export function updateLibrary(storage: StorageAdapter, update: (notebooks: Notebook[]) => Notebook[]) {
	const library: NotebookLibrary = { version: 1, notebooks: update(readLibrary(storage).notebooks) }
	storage.setItem(LIBRARY_KEY, JSON.stringify(library))
	return library
}
