import { conversationKey, type Notebook } from './library'

export const SESSIONS_KEY = 'socratica:sessions:v1'
export const INITIAL_SESSION = 'initial'

export interface StudySession {
	notebookId: string
	id: string
	title: string
	openedAt: number
	pinned?: boolean
	archived?: boolean
	deleted?: boolean
}

type SessionStorage = Pick<Storage, 'getItem'>

export function sessionKey(notebookId: string, id: string) {
	return id === INITIAL_SESSION ? conversationKey(notebookId) : `socratica:session:${id}`
}

export function readSessions(storage: SessionStorage): StudySession[] {
	const saved = storage.getItem(SESSIONS_KEY)
	if (saved === null) return []
	try {
		const data = JSON.parse(saved) as { version: 1; sessions: StudySession[] }
		if (data.version === 1 && Array.isArray(data.sessions) && data.sessions.every((session) =>
			session && !!session.notebookId && typeof session.notebookId === 'string' &&
			(session.id === INITIAL_SESSION || /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(session.id)) &&
			typeof session.title === 'string' && Number.isFinite(session.openedAt) && session.openedAt >= 0 &&
			[session.pinned, session.archived, session.deleted].every(value => value === undefined || typeof value === 'boolean')
		) && new Set(data.sessions.map((session) => sessionKey(session.notebookId, session.id))).size === data.sessions.length) {
			return data.sessions
		}
	} catch {}
	throw new Error('The session list could not be read. Your saved conversations have not been changed.')
}

export function sessionsForNotebook(sessions: StudySession[], { id }: Pick<Notebook, 'id'>) {
	const matches = sessions.filter((session) => session.notebookId === id)
	if (!matches.some((session) => session.id === INITIAL_SESSION)) {
		matches.push({ notebookId: id, id: INITIAL_SESSION, title: '', openedAt: 0 })
	}
	return matches.filter(s => !s.deleted).sort((a, b) => b.openedAt - a.openedAt)
}

export type ChatChange =
	| { action: 'rename'; title: string }
	| { action: 'pin' | 'archive' | 'delete' | 'new' | 'restore' }
	| { action: 'fork'; title: string; snapshot: string }
	| { action: 'open'; id: string }

export function changeSession(storage: Storage, notebook: Notebook, id: string, title: string, change: ChatChange) {
	const catalog = readSessions(storage)
	const chats = sessionsForNotebook(catalog, notebook)
	const current = chats.find(s => s.id === id)
	if (!current) throw new Error('This chat was deleted in another window.')
	let active = { ...current, title: current.title || title }
	const upsert = (chat: StudySession) => {
		const index = catalog.findIndex(s => s.notebookId === chat.notebookId && s.id === chat.id)
		if (index < 0) catalog.push(chat)
		else catalog[index] = chat
	}
	const fresh = (): StudySession => ({ id: crypto.randomUUID(), notebookId: notebook.id, title: '', openedAt: Date.now() })
	const oldKey = sessionKey(notebook.id, id)
	let copiedKey: string | undefined
	upsert(active)
	switch (change.action) {
		case 'rename':
			if (!change.title.trim()) throw new Error('Enter a chat name.')
			active = { ...active, title: change.title.trim().slice(0, 120) }
			break
		case 'pin': active = { ...active, pinned: !active.pinned }; break
		case 'restore': active = { ...active, archived: false, openedAt: Date.now() }; break
		case 'open': {
			const found = chats.find(s => s.id === change.id)
			if (!found) throw new Error('This chat is no longer available.')
			active = { ...found, openedAt: Date.now() }
			break
		}
		case 'new': active = fresh(); break
		case 'fork':
			active = { ...fresh(), title: ('Fork of ' + change.title).slice(0, 120) }
			copiedKey = sessionKey(notebook.id, active.id) + ':state'
			storage.setItem(copiedKey, change.snapshot)
			break
		case 'archive':
		case 'delete':
			if (change.action === 'archive') upsert({ ...active, archived: true })
			else upsert({ ...active, title: '', pinned: false, deleted: true })
			active = { ...(chats.find(s => s.id !== id && !s.archived) ?? fresh()), openedAt: Date.now() }
			break
	}
	upsert(active)
	try {
		if (change.action === 'delete') storage.setItem(oldKey + ':deleted', '1')
		storage.setItem(SESSIONS_KEY, JSON.stringify({ version: 1, sessions: catalog }))
	} catch (error) {
		if (copiedKey) storage.removeItem(copiedKey)
		if (change.action === 'delete') storage.removeItem(oldKey + ':deleted')
		throw error
	}
	if (change.action === 'delete') storage.removeItem(oldKey + ':state')
	return { chats: sessionsForNotebook(catalog, notebook), active }
}

