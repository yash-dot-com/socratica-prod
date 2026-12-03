import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BookOpen, Ellipsis, Folder, FolderInput, FolderPlus, Menu, Moon, NotebookPen, Pencil, Pin, Plus, Sun, Trash2, X } from 'lucide-react'
import { saveAppearance } from '../appearance'
import { applyLibraryChange, readNotebookCatalog, subscribeNotebookCatalog, type Notebook, type NotebookCatalog, type NotebookFolder } from '../notebooks/library'
import { useNotebookPreview } from '../notebooks/previews'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown-menu'
import '../shadcn.css'
import './notebook-library.css'

type Change = Parameters<typeof applyLibraryChange>[0]
type LibraryView = { kind: 'all' | 'pinned' } | { kind: 'folder'; id: string }
type LibraryPrompt =
	| { kind: 'newNotebook' | 'newFolder' }
	| { kind: 'renameNotebook' | 'moveNotebook' | 'deleteNotebook'; target: Notebook }
	| { kind: 'renameFolder' | 'deleteFolder'; target: NotebookFolder }

const promptTitles = {
	newNotebook: 'New notebook', newFolder: 'New folder', renameNotebook: 'Rename notebook',
	moveNotebook: 'Move notebook', deleteNotebook: 'Delete notebook?', renameFolder: 'Rename folder', deleteFolder: 'Delete folder?',
}
const dateFormat = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' })

function errorMessage(error: unknown) {
	return error instanceof Error ? error.message : String(error)
}

function loadCatalog(): { catalog: NotebookCatalog | null; error: string } {
	try { return { catalog: readNotebookCatalog(), error: '' } }
	catch (error) { return { catalog: null, error: errorMessage(error) } }
}

function NotebookCard({ notebook, onOpen, onPrompt, onPin }: {
	notebook: Notebook
	onOpen(id: string): void
	onPrompt(prompt: LibraryPrompt, trigger: HTMLButtonElement | null): void
	onPin(notebook: Notebook): void
}) {
	const preview = useNotebookPreview(notebook.id)
	const menuTrigger = useRef<HTMLButtonElement>(null)
	return <article className="nl-card">
		<button type="button" className="nl-card-open" aria-label={'Open ' + notebook.title} onClick={() => onOpen(notebook.id)}>
			<span className="nl-preview">
				{preview && <img src={preview} alt="" decoding="async" loading="lazy" />}
			</span>
			<span className="nl-card-info">
				<span className="nl-card-title">{notebook.pinned && <Pin size={14} aria-label="Pinned" />}<span>{notebook.title}</span></span>
				<time dateTime={new Date(notebook.createdAt).toISOString()}>Created {dateFormat.format(notebook.createdAt)}</time>
			</span>
		</button>
		<DropdownMenu>
			<DropdownMenuTrigger ref={menuTrigger} type="button" className="nl-more" aria-label={'Options for ' + notebook.title}>
				<Ellipsis aria-hidden="true" />
			</DropdownMenuTrigger>
			<DropdownMenuContent className="nl-menu" align="end">
				<DropdownMenuItem onClick={() => onPrompt({ kind: 'renameNotebook', target: notebook }, menuTrigger.current)}><Pencil />Rename</DropdownMenuItem>
				<DropdownMenuItem onClick={() => onPin(notebook)}><Pin />{notebook.pinned ? 'Unpin' : 'Pin'} notebook</DropdownMenuItem>
				<DropdownMenuItem onClick={() => onPrompt({ kind: 'moveNotebook', target: notebook }, menuTrigger.current)}><FolderInput />Move to folder</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem variant="destructive" onClick={() => onPrompt({ kind: 'deleteNotebook', target: notebook }, menuTrigger.current)}><Trash2 />Delete notebook</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	</article>
}

function LibraryForm({ prompt, folders, currentFolder, onCommit, onCancel }: {
	prompt: LibraryPrompt; folders: NotebookFolder[]; currentFolder: string | null
	onCommit(change: Change): Promise<void>; onCancel(): void
}) {
	const isDelete = prompt.kind === 'deleteNotebook' || prompt.kind === 'deleteFolder'
	const [value, setValue] = useState(() => {
		if (prompt.kind === 'moveNotebook') return prompt.target.folderId ?? ''
		return 'target' in prompt ? prompt.target.title : ''
	})
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState('')
	const submitting = useRef(false)
	async function submit(event: FormEvent) {
		event.preventDefault()
		if (submitting.current) return
		submitting.current = true
		setBusy(true)
		setError('')
		try {
			let change: Change
			const title = value.trim()
			switch (prompt.kind) {
				case 'newNotebook': change = { type: 'createNotebook', id: crypto.randomUUID(), title, folderId: currentFolder }; break
				case 'newFolder': change = { type: 'createFolder', id: crypto.randomUUID(), title }; break
				case 'renameNotebook':
				case 'renameFolder': change = { type: prompt.kind, id: prompt.target.id, title }; break
				case 'moveNotebook': change = { type: 'moveNotebook', id: prompt.target.id, folderId: value || null }; break
				case 'deleteNotebook': change = { type: 'trashNotebook', id: prompt.target.id }; break
				case 'deleteFolder': change = { type: 'deleteFolder', id: prompt.target.id }; break
			}
			await onCommit(change)
		} catch (cause) {
			setError(errorMessage(cause))
		} finally {
			submitting.current = false
			setBusy(false)
		}
	}
	const create = prompt.kind === 'newNotebook' || prompt.kind === 'newFolder'
	const label = prompt.kind === 'newFolder' || prompt.kind === 'renameFolder' ? 'Folder name' : 'Notebook name'
	return <form className="nl-form" onSubmit={submit}>
		<DialogTitle>{promptTitles[prompt.kind]}</DialogTitle>
		{isDelete ? <DialogDescription>{prompt.kind === 'deleteFolder'
			? 'Delete “' + prompt.target.title + '”? Its notebooks will remain in All notebooks.'
			: 'Remove “' + prompt.target.title + '” from your library?'}</DialogDescription>
			: prompt.kind === 'moveNotebook' ? <label>Folder<select value={value} onChange={event => setValue(event.target.value)}>
				<option value="">No folder</option>{folders.map(folder => <option key={folder.id} value={folder.id}>{folder.title}</option>)}
			</select></label>
			: <label>{label}<input autoComplete="off" maxLength={120} required value={value} onFocus={event => event.currentTarget.select()}
				onChange={event => setValue(event.target.value)} /></label>}
		{error && <p className="nl-error" role="alert">{error}</p>}
		<div className="nl-dialog-actions">
			<button type="button" className="nl-secondary-button" onClick={onCancel} disabled={busy}>Cancel</button>
			<button type="submit" className={isDelete ? 'nl-danger-button' : 'nl-primary-button'}
				disabled={busy || (!isDelete && prompt.kind !== 'moveNotebook' && !value.trim())}>
				{isDelete ? 'Delete' : create ? 'Create' : prompt.kind === 'moveNotebook' ? 'Move' : 'Save'}
			</button>
		</div>
	</form>
}

export function NotebookLibrary({ onOpenNotebook }: { onOpenNotebook(id: string): void }) {
	const [state, setState] = useState(loadCatalog)
	const [view, setView] = useState<LibraryView>({ kind: 'all' })
	const [drawerOpen, setDrawerOpen] = useState(false)
	const [prompt, setPrompt] = useState<LibraryPrompt | null>(null)
	const [actionError, setActionError] = useState('')
	const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
	const heading = useRef<HTMLHeadingElement>(null)
	const mobileMenu = useRef<HTMLButtonElement>(null)
	const folderMenu = useRef<HTMLButtonElement>(null)
	const returnFocus = useRef<HTMLButtonElement | null>(null)
	const folders = state.catalog?.folders ?? []
	const currentFolder = view.kind === 'folder' ? folders.find(folder => folder.id === view.id) : undefined
	const allNotebooks = view.kind !== 'pinned' && !currentFolder
	const title = currentFolder?.title ?? (view.kind === 'pinned' ? 'Pinned' : 'All notebooks')
	const notebooks = (state.catalog?.notebooks ?? []).filter(notebook => !notebook.trashedAt &&
		(view.kind !== 'pinned' || notebook.pinned) && (!currentFolder || notebook.folderId === currentFolder.id))
		.sort((a, b) => (b.openedAt ?? b.createdAt) - (a.openedAt ?? a.createdAt) || a.title.localeCompare(b.title))

	useEffect(() => {
		const refresh = () => setState(loadCatalog())
		const unsubscribe = subscribeNotebookCatalog(refresh)
		const resume = () => {
			refresh()
			setDark(document.documentElement.classList.contains('dark'))
		}
		window.addEventListener('pageshow', resume)
		refresh()
		return () => { unsubscribe(); window.removeEventListener('pageshow', resume) }
	}, [])

	function select(next: LibraryView) {
		setView(next)
		setActionError('')
		setDrawerOpen(false)
	}
	function showPrompt(next: LibraryPrompt, trigger: HTMLButtonElement | null) {
		returnFocus.current = drawerOpen ? mobileMenu.current : trigger
		setDrawerOpen(false)
		setActionError('')
		setPrompt(next)
	}
	async function commit(change: Change) {
		const catalog = await applyLibraryChange(change)
		setState({ catalog, error: '' })
		setPrompt(null)
		if (change.type === 'createFolder') select({ kind: 'folder', id: change.id })
		if (change.type === 'deleteFolder') select({ kind: 'all' })
		if (change.type === 'createNotebook') onOpenNotebook(change.id)
	}
	async function togglePin(notebook: Notebook) {
		try {
			setActionError('')
			await applyLibraryChange({ type: 'pinNotebook', id: notebook.id, pinned: !notebook.pinned })
			if (view.kind === 'pinned' && notebook.pinned) heading.current?.focus()
		} catch (error) { setActionError(errorMessage(error)) }
	}
	function changeTheme() {
		saveAppearance(dark ? 'light' : 'dark')
		setDark(!dark)
	}
	const themeButton = <button type="button" className="nl-icon nl-theme" aria-label={'Switch to ' + (dark ? 'light' : 'dark') + ' mode'} onClick={changeTheme}>
		{dark ? <Sun /> : <Moon />}
	</button>
	const navigation = <>
		<button type="button" className="nl-primary-button nl-new" onClick={e => showPrompt({ kind: 'newNotebook' }, e.currentTarget)}>
			<Plus />New notebook
		</button>
		<nav className="nl-links" aria-label="Notebooks">
			<button type="button" aria-current={view.kind !== 'pinned' && !currentFolder ? 'page' : undefined} onClick={() => select({ kind: 'all' })}>
				<BookOpen /> All notebooks
			</button>
			<button type="button" aria-current={view.kind === 'pinned' ? 'page' : undefined} onClick={() => select({ kind: 'pinned' })}><Pin /> Pinned</button>
		</nav>
		<section className="nl-folders" aria-label="Folders">
			<h2>Folders</h2>
			{folders.map(folder => <button key={folder.id} type="button" title={folder.title} aria-current={folder.id === currentFolder?.id ? 'page' : undefined}
				onClick={() => select({ kind: 'folder', id: folder.id })}><Folder /><span>{folder.title}</span></button>)}
			<button type="button" className="nl-add-folder" onClick={e => showPrompt({ kind: 'newFolder' }, e.currentTarget)}><FolderPlus />New folder</button>
		</section>
	</>
	return <div className="nl-screen">
		<aside className="nl-sidebar" aria-label="Library navigation"><div className="nl-brand-row"><div className="nl-brand">Socratica</div>{themeButton}</div>{navigation}</aside>
		<main className="nl-main">
			<header className="nl-header" data-all={allNotebooks}>
				<button ref={mobileMenu} type="button" className="nl-nav-toggle nl-icon" aria-label="Open library navigation" aria-haspopup="dialog" aria-expanded={drawerOpen}
					onClick={() => setDrawerOpen(true)}><Menu /></button>
				<h1 ref={heading} tabIndex={-1} className={allNotebooks ? 'nl-sr-title' : undefined}>{title}</h1>
				{allNotebooks && <span className="nl-mobile-brand">Socratica</span>}
				{currentFolder && <DropdownMenu><DropdownMenuTrigger type="button" ref={folderMenu} className="nl-icon" aria-label={'Folder options for ' + title}><Ellipsis /></DropdownMenuTrigger>
					<DropdownMenuContent align="start" className="nl-menu">
						<DropdownMenuItem onClick={() => showPrompt({ kind: 'renameFolder', target: currentFolder }, folderMenu.current)}><Pencil />Rename folder</DropdownMenuItem>
						<DropdownMenuItem variant="destructive" onClick={() => showPrompt({ kind: 'deleteFolder', target: currentFolder }, folderMenu.current)}><Trash2 />Delete folder</DropdownMenuItem>
					</DropdownMenuContent></DropdownMenu>}
				{themeButton}
			</header>
			<div className="nl-content">
				{(actionError || state.error) && <div className="nl-error" role="alert">{actionError || state.error}
					{state.error && <button type="button" className="nl-secondary-button" onClick={() => setState(loadCatalog())}>Try again</button>}</div>}
				{state.catalog && (notebooks.length > 0 ? <div className="nl-grid">{notebooks.map(notebook =>
					<NotebookCard key={notebook.id} notebook={notebook} onOpen={onOpenNotebook} onPin={togglePin} onPrompt={showPrompt} />)}</div> :
					<div className="nl-empty">
						{view.kind === 'pinned' ? <Pin /> : currentFolder ? <Folder /> : <NotebookPen />}
						<h2>{view.kind === 'pinned' ? 'No pinned notebooks' : currentFolder ? 'This folder is empty' : 'No notebooks yet'}</h2>
						{view.kind === 'pinned' ? <p>Pin a notebook from its options menu.</p> :
							<button type="button" className="nl-text-button" onClick={e => showPrompt({ kind: 'newNotebook' }, e.currentTarget)}>Create a notebook</button>}
					</div>)}
			</div>
		</main>
		<Dialog open={drawerOpen} onOpenChange={setDrawerOpen}>
			<DialogContent className="nl-drawer" showCloseButton={false} finalFocus={mobileMenu}>
				<div className="nl-drawer-head"><DialogTitle>Library navigation</DialogTitle><button type="button" className="nl-icon" aria-label="Close navigation" onClick={() => setDrawerOpen(false)}><X /></button></div>
				{navigation}
			</DialogContent>
		</Dialog>
		<Dialog open={prompt !== null} onOpenChange={open => { if (!open) setPrompt(null) }}>
			<DialogContent className="nl-dialog" showCloseButton={false}
				finalFocus={() => returnFocus.current?.isConnected ? returnFocus.current : heading.current}>
				{prompt && <LibraryForm prompt={prompt} folders={folders} currentFolder={currentFolder?.id ?? null} onCommit={commit} onCancel={() => setPrompt(null)} />}
			</DialogContent>
		</Dialog>
	</div>
}
