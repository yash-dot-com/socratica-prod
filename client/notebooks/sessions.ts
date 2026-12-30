import type { TLPageId } from 'tldraw'
import { conversationKey, type Notebook } from './library'

export const SESSIONS_KEY = 'socratica:sessions:v1'
export const INITIAL_SESSION = 'initial'

export interface StudySession {
	notebookId: string
	id: string
	title: string
	openedAt: number
	pageId?: TLPageId
	pinned?: boolean
	deleted?: true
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
			(session.pageId === undefined || (typeof session.pageId === 'string' && session.pageId.startsWith('page:'))) &&
			(session.pinned === undefined || typeof session.pinned === 'boolean') &&
			(session.deleted === undefined || session.deleted === true) &&
			typeof session.title === 'string' && Number.isFinite(session.openedAt) && session.openedAt >= 0
		) && new Set(data.sessions.map((session) => sessionKey(session.notebookId, session.id))).size === data.sessions.length) {
			const pages = new Set<string>()
			for (const chat of data.sessions) {
				if (!chat.pageId) continue
				const key = JSON.stringify([chat.notebookId, chat.pageId])
				if (pages.has(key)) throw new Error('Duplicate board')
				pages.add(key)
			}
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
	return matches.filter(session => !session.deleted).sort((a, b) => b.openedAt - a.openedAt)
}


export function chatKey(chat: StudySession) {
	return sessionKey(chat.notebookId, chat.id)
}

export function saveSessions(storage: Pick<Storage, 'setItem'>, sessions: StudySession[]) {
	storage.setItem(SESSIONS_KEY, JSON.stringify({ version: 1, sessions }))
}

// Retain only the IDs needed to retire legacy chats and their separately stored boards.
export function saveChatChanges(storage: Storage, chats: StudySession[], removed?: StudySession) {
	const deleted = readSessions(storage).filter(chat => chat.deleted)
	if (removed && !deleted.some(chat => chatKey(chat) === chatKey(removed))) {
		const { notebookId, id, pageId } = removed
		deleted.push({ notebookId, id, pageId, deleted: true, title: '', openedAt: 0 })
	}
	const retired = new Set(deleted.map(chatKey))
	if (chats.some(chat => retired.has(chatKey(chat)))) throw new Error('Chat list changed. Reload to continue.')
	saveSessions(storage, [...chats, ...deleted])
}

export function chatTitle(text: string) {
	const line = text.trim().split('\n', 1)[0].replace(/\s+/g, ' ')
	return Array.from(line.slice(0, 160)).slice(0, 80).join('')
}

// Bind the original conversation to its existing board before leaving it.
// A new chat gets a stable page ID in the same store, even across reloads.
export function openSession(chats: StudySession[], active: StudySession, target: StudySession,
	currentPage: TLPageId, newPage: () => TLPageId) {
	const key = chatKey(target)
	const existing = chats.find(chat => chatKey(chat) === key)
	const selected = {
		...(existing ?? target),
		openedAt: Date.now(),
		pageId: existing?.pageId ?? (active.notebookId === target.notebookId ? newPage() : undefined),
	}
	const next = chats.map(chat => chat === existing ? selected : chat === active && !chat.pageId
		? { ...active, pageId: currentPage } : chat)
	if (!existing) next.unshift(selected)
	return { next, selected }
}
