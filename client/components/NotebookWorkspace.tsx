import { type ComponentType, lazy, Suspense, useState } from 'react'
import { ACTIVE_KEY, conversationKey, type Notebook, readLibrary } from '../notebooks/library'
import { readSessions, sessionKey, sessionsForNotebook } from '../notebooks/sessions'
import { Alert, AlertDescription } from './ui/alert'

const OnboardingPreview = import.meta.env.DEV ? lazy(() => import('./StudySetup')) : null

export interface NotebookEditorProps {
	notebook: Notebook
	sessionStorageKey: string
}

export function NotebookWorkspace({ editor: Editor }: { editor: ComponentType<NotebookEditorProps> }) {
	const [initial] = useState(() => {
		try {
			const library = readLibrary(localStorage)
			const recent = localStorage.getItem(ACTIVE_KEY) ?? (localStorage.getItem(`${conversationKey('legacy')}:state`) ? 'legacy' : '')
			const notebook = library.notebooks.find((item) => item.id === recent) ?? library.notebooks[0]
			try {
				const [session] = sessionsForNotebook(readSessions(localStorage), notebook)
				return { notebook, persistenceKey: sessionKey(notebook.id, session.id), error: '' }
			} catch (error) {
				return { notebook, persistenceKey: conversationKey(notebook.id), error: String(error) }
			}
		} catch (error) {
			return { notebook: null, persistenceKey: '', error: String(error) }
		}
	})
	const { notebook, persistenceKey, error } = initial

	return <div className="notebook-workspace">
		{notebook && <main className="notebook-stage">
			<Editor notebook={notebook} sessionStorageKey={persistenceKey} />
		</main>}
		{error && <div className="app-ui notebook-storage-error"><Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert></div>}
		{OnboardingPreview && <Suspense fallback={null}><OnboardingPreview /></Suspense>}
	</div>
}
