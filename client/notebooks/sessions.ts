import { conversationKey, type Notebook } from './library'

export const SESSIONS_KEY = 'socratica:sessions:v1'
export const INITIAL_SESSION = 'initial'

export interface StudySession {
	notebookId: string
	id: string
	title: string
	openedAt: number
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
			typeof session.title === 'string' && Number.isFinite(session.openedAt) && session.openedAt >= 0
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
	return matches.sort((a, b) => b.openedAt - a.openedAt)
}

