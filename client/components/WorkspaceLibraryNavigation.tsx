import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { TldrawAgentApp } from '../agent/TldrawAgentApp'
import { readNotebookCatalog } from '../notebooks/library'
import { NotebookLibrary } from './NotebookLibrary'
import { notebookLibraryUrl } from './NotebookWorkspace'

interface BoardSession { id: string; url: string; title: string; save(): void }
interface Navigation { register(session: BoardSession): void; show(): void }
const LibraryNavigation = createContext<Navigation | null>(null)
const saveFailure = 'Your current conversation could not be saved. Return to the open notebook to keep working, or free up storage and try again.'

export function useRegisterNotebook(id: string, app: TldrawAgentApp | null) {
	const navigation = useContext(LibraryNavigation)
	useLayoutEffect(() => {
		if (app) navigation?.register({ id, url: location.href, title: document.title, save: () => app.persistence.flush() })
	}, [id, app, navigation])
}

export const useNotebookNavigation = () => useContext(LibraryNavigation)

export function WorkspaceLibraryNavigation({ children }: { children: ReactNode }) {
	const board = useRef<BoardSession | null>(null)
	const [workspaceKey, setWorkspaceKey] = useState(() => new URL(location.href).searchParams.get('notebook') || '')
	const [inLibrary, setInLibrary] = useState(false)
	const [saveError, setSaveError] = useState('')
	const libraryContainer = useRef<HTMLDivElement>(null)
	const navigation = useMemo<Navigation>(() => ({
		register(session) { board.current = session },
		show() {
			if (board.current) {
				board.current.url = location.href
				board.current.title = document.title
			}
			history.pushState({ libraryFrom: location.href }, '', notebookLibraryUrl())
			setSaveError('')
			setInLibrary(true)
		},
	}), [])

	const canSwitch = useCallback(() => {
		try { board.current?.save(); return true }
		catch { setSaveError(saveFailure); return false }
	}, [])

	useEffect(() => {
		function sync() {
			const params = new URL(location.href).searchParams
			const id = params.get('notebook')
			if (history.state?.libraryFrom || (!id && !params.has('lesson'))) {
				setInLibrary(true)
				return
			}
			if (id) {
				try {
					const saved = readNotebookCatalog().notebooks.find(item => item.id === id)
					if (saved?.trashedAt !== undefined) {
						history.replaceState({ libraryFrom: null }, '', notebookLibraryUrl())
						setInLibrary(true)
						return
					}
					if (saved && board.current?.id === id) board.current.title = saved.title + ' · Socratica'
				} catch { /* Keep the open document available when its catalog cannot be read. */ }
			}
			if (id && id !== board.current?.id) {
				if (!canSwitch()) {
					history.pushState({ libraryFrom: board.current?.url }, '', notebookLibraryUrl())
					setInLibrary(true)
					return
				}
				setWorkspaceKey(id)
			}
			setSaveError('')
			setInLibrary(false)
		}
		window.addEventListener('popstate', sync)
		return () => window.removeEventListener('popstate', sync)
	}, [canSwitch])

	useLayoutEffect(() => {
		if (inLibrary) {
			document.title = 'Notebooks · Socratica'
			libraryContainer.current?.focus({ preventScroll: true })
		} else if (board.current) document.title = board.current.title
	}, [inLibrary])

	function openNotebook(id: string) {
		const current = board.current
		if (current?.id === id && history.state?.libraryFrom === current.url) {
			history.back()
			return
		}
		if (id !== current?.id && !canSwitch()) return
		const url = new URL(id === current?.id ? current.url : notebookLibraryUrl())
		url.searchParams.set('notebook', id)
		if (current?.id === 'landing-sphere' && id !== current.id) {
			// Lesson routing is initialized once per document, and uses a separate demo board.
			location.assign(url.href)
			return
		}
		history.pushState(null, '', url.href)
		setSaveError('')
		setWorkspaceKey(id)
		setInLibrary(false)
	}

	return <LibraryNavigation.Provider value={navigation}>
		{/* A keyed unmount lets tldraw finish pending writes without unloading this document. */}
		<div key={workspaceKey} className="notebook-route-board" inert={inLibrary} aria-hidden={inLibrary || undefined}>{children}</div>
		{inLibrary && <div ref={libraryContainer} className="notebook-route-library" tabIndex={-1}>
			{saveError && <div role="alert" className="notebook-route-save-error">{saveError}
				<button type="button" onClick={() => board.current && openNotebook(board.current.id)}>Return to open notebook</button>
			</div>}
			<NotebookLibrary onOpenNotebook={openNotebook} />
		</div>}
	</LibraryNavigation.Provider>
}

