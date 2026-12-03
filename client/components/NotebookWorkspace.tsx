import { createContext, type ComponentType, useEffect, useState } from 'react'
import { ACTIVE_KEY, applyLibraryChange, conversationKey, type Notebook, readLibrary, readNotebookCatalog } from '../notebooks/library'
import { changeSession, INITIAL_SESSION, readSessions, SESSIONS_KEY, sessionKey, sessionsForNotebook, type ChatChange, type StudySession } from '../notebooks/sessions'
import { Alert, AlertDescription } from './ui/alert'
import { isEmbeddedLesson, isSphereWorkspace } from '../landing/lessonRoute'

export interface NotebookEditorProps { notebook: Notebook; sessionStorageKey: string }
export const ChatSessionsContext = createContext<{
 notebook: Notebook; active: StudySession; chats: StudySession[]; change(title: string, action: ChatChange): Promise<void>
} | null>(null)

function loadWorkspace() {
 const params = new URLSearchParams(location.search)
 let notebook: Notebook | undefined
 let error = ''
 try {
  if (isSphereWorkspace) notebook = { id: 'landing-sphere', title: 'Volume of a sphere', pinned: false, createdAt: 0 }
  else {
   const requested = params.get('notebook')
   const library = requested && requested !== 'legacy' ? readNotebookCatalog(localStorage) : readLibrary(localStorage)
   const recent = requested || localStorage.getItem(ACTIVE_KEY) || (localStorage.getItem(`${conversationKey('legacy')}:state`) ? 'legacy' : '')
   const available = library.notebooks.filter(n => !n.trashedAt)
   notebook = available.find(n => n.id === recent) ?? (params.has('notebook') ? undefined : available[0])
   if (!notebook) throw new Error('This notebook is unavailable. Open your library to choose another notebook.')
  }
  const chats = sessionsForNotebook(isEmbeddedLesson ? [] : readSessions(localStorage), notebook)
  const active = chats.find(s => s.id === params.get('chat')) ?? chats.find(s => !s.archived) ?? chats[0]
  if (active) return { notebook, chats, active, error }
 } catch (cause) { error = String(cause) }
 const active: StudySession = { notebookId: notebook?.id ?? '', id: INITIAL_SESSION, title: '', openedAt: 0 }
 return { notebook, chats: [active], active, error }
}

export function notebookLibraryUrl() {
 const url = new URL(location.href)
 for (const key of ['chat', 'notebook', 'lesson', 'embed']) url.searchParams.delete(key)
 url.searchParams.set('workspace', '')
 url.hash = ''
 return url.href
}

export function chatUrl(notebookId: string, id: string) {
 const url = new URL(location.href)
 url.searchParams.set('workspace', '')
 url.searchParams.set('notebook', notebookId)
 url.searchParams.set('chat', id)
 url.searchParams.delete('embed')
 url.hash = ''
 return url
}

export function NotebookWorkspace({ editor: Editor }: { editor: ComponentType<NotebookEditorProps> }) {
 const [state, setState] = useState(loadWorkspace)
 const { notebook, chats, active, error } = state
 useEffect(() => {
  if (!notebook || isSphereWorkspace) return
  const url = new URL(location.href)
  if (!url.searchParams.get('notebook')) {
   url.searchParams.set('notebook', notebook.id)
   history.replaceState(history.state, '', url)
  }
  document.title = notebook.title + ' · Socratica'
  void applyLibraryChange({ type: 'openNotebook', id: notebook.id }).catch(cause => {
   setState(previous => ({ ...previous, error: String(cause) }))
  })
 }, [notebook])
 useEffect(() => {
  if (!notebook || isEmbeddedLesson) return
  const sync = (e: StorageEvent) => {
   if (e.key !== SESSIONS_KEY) return
   try {
    const next = sessionsForNotebook(readSessions(localStorage), notebook)
    setState(old => {
     const current = next.find(s => s.id === old.active.id)
     const active = current ?? next.find(s => !s.archived) ?? next[0]
     return active ? { ...old, chats: next, active } : old
    })
   } catch (cause) { setState(old => ({ ...old, error: String(cause) })) }
  }
  window.addEventListener('storage', sync)
  return () => window.removeEventListener('storage', sync)
 }, [notebook])
 async function change(title: string, action: ChatChange) {
  if (!notebook || error) throw new Error(error || 'This notebook is unavailable.')
  function commit() {
   const next = changeSession(localStorage, notebook!, active.id, title, action)
   if (next.active.id !== active.id) history.replaceState(history.state, '', chatUrl(notebook!.id, next.active.id))
   setState(old => ({ ...old, ...next }))
  }
  if (navigator.locks) await navigator.locks.request(SESSIONS_KEY, commit)
  else commit()
 }
 return <div className="notebook-workspace">
  {notebook && <ChatSessionsContext.Provider value={{ notebook, active, chats, change }}><main className="notebook-stage">
   <Editor notebook={notebook} sessionStorageKey={sessionKey(notebook.id, active.id)} />
  </main></ChatSessionsContext.Provider>}
  {error && <div className="app-ui notebook-storage-error"><Alert variant="destructive" role="alert"><AlertDescription>{error} <a href={notebookLibraryUrl()}>Back to notebooks</a></AlertDescription></Alert></div>}
 </div>
}
