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
		// Best-effort: a full/blocked storage must not brick the workspace;
		// the in-memory legacy library can still open the existing board.
		try { storage.setItem(LIBRARY_KEY, JSON.stringify(library)) } catch { /* retry on next write */ }
		return library
	}
	let library: NotebookLibrary
	try {
		library = JSON.parse(saved) as NotebookLibrary
	} catch {
		throw new Error('The notebook library could not be read. Your saved data has not been changed.')
	}
	if (!library || library.version !== 1 || !Array.isArray(library.notebooks) || !library.notebooks.length ||
		library.notebooks.some((n) => !n || typeof n.id !== 'string' || !n.id ||
			typeof n.title !== 'string' || !n.title.trim() || typeof n.pinned !== 'boolean' ||
			!Number.isFinite(n.createdAt)) ||
		new Set(library.notebooks.map((n) => n.id)).size !== library.notebooks.length) {
		throw new Error('The chat library could not be read. Your saved data has not been changed.')
	}
	return library
}
