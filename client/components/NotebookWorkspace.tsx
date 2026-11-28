import { type ComponentType, type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, BookOpenText, ChevronDown, Settings2 } from 'lucide-react'
import { useValue } from 'tldraw'
import type { TldrawAgentApp } from '../agent/TldrawAgentApp'
import { DEFAULT_STUDY_PREFERENCES, type StudyPreferences } from '../../shared/types/StudyPreferences'
import { ACTIVE_KEY, LIBRARY_KEY, conversationKey, type Notebook, type NotebookLibrary, readLibrary, updateLibrary } from '../notebooks/library'
import { captureNotebookPreview } from '../notebooks/previews'
import { readStudyPreferences, saveStudyPreferences } from '../notebooks/studyPreferences'
import { Alert, AlertDescription } from './ui/alert'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog'
import { Input } from './ui/input'
import { CanvasLabMenu } from './CanvasLabMenu'
import { NotebookShelf, NotebookSwitcher } from './NotebookShelf'
import { StudySetup } from './StudySetup'

export interface NotebookEditorProps {
	notebook: Notebook
	onReady: (app: TldrawAgentApp | null) => void
	onNewNotebook: () => void
}
type NameDialog = { type: 'create' } | { type: 'notebook'; id: string }

export function NotebookWorkspace({ editor: Editor }: { editor: ComponentType<NotebookEditorProps> }) {
	const [initial] = useState(() => {
		try {
			const library = readLibrary(localStorage)
			const recent = localStorage.getItem(ACTIVE_KEY) ?? (localStorage.getItem(`${conversationKey('legacy')}:state`) ? 'legacy' : '')
			return { library, recent, error: '' }
		} catch (error) { return { library: null, recent: '', error: String(error) } }
	})
	const [library, setLibrary] = useState<NotebookLibrary | null>(initial.library)
	const [preferences, setPreferences] = useState(readStudyPreferences)
	const [setup, setSetup] = useState<'intro' | 'edit' | null>(() =>
		!preferences && !initial.recent && initial.library?.notebooks.length === 1 ? 'intro' : null)
	const [active, setActive] = useState(() =>
		initial.library?.notebooks.find((item) => item.id === initial.recent)?.id ?? initial.library?.notebooks[0]?.id ?? '')
	const [focusBook, setFocusBook] = useState('')
	const [app, setApp] = useState<TldrawAgentApp | null>(null)
	const appRef = useRef<TldrawAgentApp | null>(null)
	const [error, setError] = useState(initial.error)
	const [dialog, setDialog] = useState<NameDialog | null>(null)
	const [switching, setSwitching] = useState(false)
	const [name, setName] = useState('')
	const capture = useRef<(() => void) | undefined>(undefined)
	const captureVersions = useRef(new Map<string, number>())
	const notebook = library?.notebooks.find((item) => item.id === active)
	const onReady = useCallback((instance: TldrawAgentApp | null) => {
		appRef.current = instance
		setApp(instance)
	}, [])

	useEffect(() => {
		if (!app || !active) return
		const editor = app.editor
		let timer: ReturnType<typeof setTimeout> | undefined
		const take = () => {
			clearTimeout(timer)
			timer = undefined
			const version = (captureVersions.current.get(active) ?? 0) + 1
			captureVersions.current.set(active, version)
			void captureNotebookPreview(editor, active, () => captureVersions.current.get(active) === version)
		}
		const schedule = () => { clearTimeout(timer); timer = setTimeout(take, 900) }
		const stop = editor.store.listen(schedule, { scope: 'document' })
		capture.current = take
		return () => { stop(); clearTimeout(timer); if (capture.current === take) capture.current = undefined }
	}, [app, active])

	const attempt = (action: () => void) => {
		try { action(); setError('') } catch (error) {
			setError(error instanceof Error ? error.message : 'Could not save changes. Check your local storage.')
		}
	}
	const finishSetup = (value: StudyPreferences) => attempt(() => {
		saveStudyPreferences(value)
		setPreferences(value)
		setSetup(null)
	})
	const closeSetup = () => {
		if (setup === 'intro') finishSetup(DEFAULT_STUDY_PREFERENCES)
		else setSetup(null)
	}
	const checkpoint = () => {
		const current = appRef.current
		if (!current) return
		for (const agent of current.agents.getAgents()) agent.cancel()
		current.persistence.flush()
		capture.current?.()
	}
	const open = (id: string) => attempt(() => {
		if (id !== active) {
			checkpoint()
			localStorage.setItem(ACTIVE_KEY, id)
			onReady(null)
			setActive(id)
		}
		setSwitching(false)
	})
	const goToLibrary = () => attempt(() => {
		checkpoint()
		setFocusBook(active)
		onReady(null)
		setActive('')
	})
	const openName = (target: NameDialog, title = '') => { setName(title); setDialog(target) }
	const saveName = (event: FormEvent) => {
		event.preventDefault()
		const title = name.trim().slice(0, 100)
		if (!title || !dialog) return
		attempt(() => {
			if (dialog.type === 'create') {
				const created: Notebook = { id: crypto.randomUUID(), title, pinned: false, createdAt: Date.now() }
				checkpoint()
				const next = updateLibrary(localStorage, (items) => [created, ...items])
				setLibrary(next)
				localStorage.setItem(ACTIVE_KEY, created.id)
				onReady(null)
				setActive(created.id)
			} else {
				setLibrary(updateLibrary(localStorage, (items) => items.map((item) => item.id === dialog.id ? { ...item, title } : item)))
			}
			setDialog(null)
		})
	}
	useEffect(() => {
		const refresh = (event: StorageEvent) => {
			if (event.key !== LIBRARY_KEY && event.key !== null) return
			try { setLibrary(readLibrary(localStorage)) } catch (error) { setError(String(error)) }
		}
		window.addEventListener('storage', refresh)
		return () => window.removeEventListener('storage', refresh)
	}, [])
	useEffect(() => {
		if (!active || setup || dialog) return
		const shortcut = (event: KeyboardEvent) => {
			if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return
			event.preventDefault()
			setSwitching((open) => !open)
		}
		window.addEventListener('keydown', shortcut, { capture: true })
		return () => window.removeEventListener('keydown', shortcut, { capture: true })
	}, [active, setup, dialog])

	return <div className="notebook-workspace">
		{notebook ? <main className="notebook-stage" key={notebook.id}>
			<WorkspaceBar title={notebook.title} app={app} onLibrary={goToLibrary} onSwitch={() => setSwitching(true)} onSettings={() => setSetup('edit')} />
			<Editor notebook={notebook} onReady={onReady} onNewNotebook={() => openName({ type: 'create' })} />
	</main> : library && <NotebookShelf notebooks={library.notebooks}
			focusBook={focusBook} onOpen={open} onCreate={() => openName({ type: 'create' })} onSettings={() => setSetup('edit')}
			onRename={(item) => openName({ type: 'notebook', id: item.id }, item.title)}
			onPin={(notebook) => attempt(() => setLibrary(updateLibrary(localStorage, (items) => items.map((item) =>
				item.id === notebook.id ? { ...item, pinned: !item.pinned } : item))))} />}
		{error && <div className="app-ui notebook-storage-error"><Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert></div>}
		<Dialog open={setup !== null} onOpenChange={(open) => { if (!open) closeSetup() }}>
			{setup && <StudySetup initial={preferences} editing={setup === 'edit'} onSave={finishSetup} onSkip={closeSetup} />}
		</Dialog>
		<Dialog open={switching} onOpenChange={setSwitching}>
			{switching && <DialogContent className="app-ui notebook-switch-dialog" onCloseAutoFocus={(event) => {
				event.preventDefault()
				requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.workspace-notebook')?.focus())
			}}>
				<DialogHeader><DialogTitle>Switch notebook</DialogTitle><DialogDescription className="sr-only">Find and open another notebook.</DialogDescription></DialogHeader>
				<NotebookSwitcher notebooks={library?.notebooks ?? []} active={active} onOpen={open} />
			</DialogContent>}
		</Dialog>
		<Dialog open={dialog !== null} onOpenChange={(open) => { if (!open) setDialog(null) }}>
			<DialogContent className="app-ui sm:max-w-md"><form onSubmit={saveName} className="space-y-6">
				<DialogHeader><DialogTitle>{dialog?.type === 'create' ? 'New notebook' : 'Rename notebook'}</DialogTitle>
					<DialogDescription className="sr-only">Choose a name for the notebook.</DialogDescription></DialogHeader>
				<div className="space-y-2"><label htmlFor="notebook-name" className="block text-sm font-medium">Notebook name</label>
					<Input id="notebook-name" autoFocus value={name} maxLength={100} placeholder="e.g. Forces and motion" onChange={(event) => setName(event.target.value)} /></div>
				<DialogFooter><Button type="button" variant="ghost" onClick={() => setDialog(null)}>Cancel</Button><Button type="submit" disabled={!name.trim()}>{dialog?.type === 'create' ? 'Create notebook' : 'Save name'}</Button></DialogFooter>
			</form></DialogContent>
		</Dialog>
	</div>
}

function WorkspaceBar({ title, app, onLibrary, onSwitch, onSettings }: {
	title: string; app: TldrawAgentApp | null; onLibrary(): void; onSwitch(): void; onSettings(): void
}) {
	const agent = app?.agents.getAgent()
	const lessonsOpen = useValue('study workspace lessons open', () => !!agent?.teaching.getPanel(), [agent])
	return <header className="app-ui workspace-bar">
		<div className="workspace-location">
			<Button type="button" variant="ghost" className="workspace-library" onClick={onLibrary}><ArrowLeft /> Library</Button>
			<Button type="button" variant="ghost" className="workspace-notebook" aria-label={`Switch notebook. Current notebook ${title}`}
				aria-keyshortcuts="Meta+K Control+K" title="Switch notebook (⌘K / Ctrl+K)" onClick={onSwitch}>
				<span className="truncate">{title}</span><ChevronDown className="size-3.5 opacity-65" />
			</Button>
		</div>
		<div className="workspace-actions">
			<CanvasLabMenu editor={app?.editor} />
			<Button type="button" variant={lessonsOpen ? 'secondary' : 'ghost'} className="workspace-lessons" disabled={!agent}
				aria-expanded={lessonsOpen} aria-controls={lessonsOpen ? 'lesson-library' : undefined}
				onClick={() => lessonsOpen ? agent?.teaching.closeLibrary() : agent?.teaching.openLibrary()}>
				<BookOpenText /> Lessons
			</Button>
			<Button type="button" variant="ghost" size="icon-sm" className="workspace-study-settings" aria-label="Study settings" title="Study settings" onClick={onSettings}><Settings2 /></Button>
		</div>
	</header>
}
