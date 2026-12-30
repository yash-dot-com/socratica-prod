import { type ComponentType, useState } from 'react'
import { ACTIVE_KEY, conversationKey, type Notebook, readLibrary } from '../notebooks/library'
import { readSessions, sessionKey, sessionsForNotebook, type StudySession } from '../notebooks/sessions'
import { Alert, AlertDescription } from './ui/alert'
import { SidebarProvider } from './ui/sidebar'

export interface NotebookEditorProps {
	notebook: Notebook
	sessionStorageKey: string
	chats: StudySession[]
	active: StudySession
	onChange(chats: StudySession[], active: StudySession): void
}

function loadChats() {
	const library = readLibrary(localStorage)
	const recent = localStorage.getItem(ACTIVE_KEY) ?? (localStorage.getItem(`${conversationKey('legacy')}:state`) ? 'legacy' : '')
	const sessions = readSessions(localStorage)
	// Older installations can have several board stores. Keep them accessible in one flat list.
	const chats = library.notebooks.flatMap(book => sessionsForNotebook(sessions, book))
		.sort((a, b) => b.openedAt - a.openedAt)
	const active = chats.find(chat => chat.notebookId === recent) ?? chats[0]
	return { library, chats, active }
}

export function NotebookWorkspace({ editor: Editor }: { editor: ComponentType<NotebookEditorProps> }) {
	const [state, setState] = useState(() => {
		try { return { ...loadChats(), error: '' } }
		catch (error) { return { error: String(error) } }
	})
	if (!('active' in state)) return <div className="app-ui notebook-storage-error">
		<Alert variant="destructive" role="alert"><AlertDescription>{state.error} Reload to try again.</AlertDescription></Alert>
	</div>
	const { active, chats, library } = state
	const notebook = library.notebooks.find(item => item.id === active.notebookId)!
	return <SidebarProvider className="notebook-workspace">
		<Editor key={notebook.id} notebook={notebook} sessionStorageKey={sessionKey(notebook.id, active.id)}
			chats={chats} active={active} onChange={(chats, active) => setState({ library, chats, active, error: '' })} />
	</SidebarProvider>
}
