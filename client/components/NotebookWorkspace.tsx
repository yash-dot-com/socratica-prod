import { ComponentType, FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { BookOpen, BookOpenText, ChevronDown, File, MoreHorizontal, Plus, X } from 'lucide-react'
import { PageRecordType, TLPageId, useValue } from 'tldraw'
import { TldrawAgentApp } from '../agent/TldrawAgentApp'
import { ACTIVE_KEY, LIBRARY_KEY, Notebook, NotebookLibrary, readLibrary, updateLibrary } from '../notebooks/library'
import { Alert, AlertDescription } from './ui/alert'
import { Button } from './ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu'
import { Input } from './ui/input'
import { CanvasLabMenu } from './CanvasLabMenu'
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarHeader, SidebarMenu, SidebarMenuAction, SidebarMenuButton, SidebarMenuItem, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem, SidebarProvider, useSidebar } from './ui/sidebar'

export interface NotebookEditorProps {
	notebook: Notebook
	onReady: (app: TldrawAgentApp | null) => void
	onNewNotebook: () => void
}
type NameDialog = { type: 'create' } | { type: 'notebook'; id: string } | { type: 'page'; id: TLPageId }

export function NotebookWorkspace({ editor: Editor }: { editor: ComponentType<NotebookEditorProps> }) {
	const [initial] = useState(() => {
		try {
			const library = readLibrary(localStorage)
			const active = library.notebooks.find((n) => n.id === localStorage.getItem(ACTIVE_KEY)) ?? library.notebooks[0]
			return { library, active, error: '' }
		} catch (error) { return { library: null, active: null, error: String(error) } }
	})
	const [library, setLibrary] = useState<NotebookLibrary | null>(initial.library)
	const [active, setActive] = useState(initial.active?.id ?? '')
	const [expandedNotebook, setExpandedNotebook] = useState<string | null>(null)
	const [app, setApp] = useState<TldrawAgentApp | null>(null)
	const appRef = useRef<TldrawAgentApp | null>(null)
	const [error, setError] = useState(initial.error)
	const [dialog, setDialog] = useState<NameDialog | null>(null)
	const [name, setName] = useState('')
	const onReady = useCallback((instance: TldrawAgentApp | null) => {
		appRef.current = instance
		setApp(instance)
	}, [])
	const pages = useValue('notebook pages', () => app?.editor.getPages() ?? [], [app])
	const currentPage = useValue('notebook page', () => app?.editor.getCurrentPageId(), [app])
	const notebook = library?.notebooks.find((n) => n.id === active)

	const attempt = (action: () => void) => {
		try { action(); setError('') } catch (error) {
			setError(error instanceof Error ? error.message : 'Could not save changes. Check your browser storage.')
		}
	}
	const checkpoint = () => {
		const current = appRef.current
		if (!current) throw new Error('Please wait for the notebook to finish loading.')
		for (const agent of current.agents.getAgents()) agent.cancel()
		current.persistence.flush()
	}
	const selectNotebook = (id: string, onSelected?: () => void) => attempt(() => {
		if (id === active) { onSelected?.(); return }
		checkpoint()
		localStorage.setItem(ACTIVE_KEY, id)
		setApp(null)
		appRef.current = null
		setActive(id)
		setExpandedNotebook(null)
		onSelected?.()
	})
	const openName = (target: NameDialog, title = '') => { setName(title); setDialog(target) }
	const saveName = (event: FormEvent) => {
		event.preventDefault()
		const title = name.trim().slice(0, 100)
		if (!title || !dialog) return
		attempt(() => {
			if (dialog.type === 'page') {
				appRef.current?.editor.updatePage({ id: dialog.id, name: title })
			} else if (dialog.type === 'create') {
				checkpoint()
				const created: Notebook = { id: crypto.randomUUID(), title, pinned: false, createdAt: Date.now() }
				// Save the catalog first: board/chat keys are derived from this stable ID.
				const next = updateLibrary(localStorage, (items) => [created, ...items])
				setLibrary(next)
				localStorage.setItem(ACTIVE_KEY, created.id)
				setApp(null); appRef.current = null; setActive(created.id)
			} else {
				setLibrary(updateLibrary(localStorage, (items) => items.map((n) => n.id === dialog.id ? { ...n, title } : n)))
			}
			setDialog(null)
		})
	}
	const addPage = () => attempt(() => {
		checkpoint()
		const editor = appRef.current!.editor
		if (editor.getPages().length >= editor.options.maxPages) throw new Error('This notebook has reached its page limit.')
		const id = PageRecordType.createId()
		editor.createPage({ id, name: `Page ${editor.getPages().length + 1}` })
		editor.setCurrentPage(id)
	})
	useEffect(() => {
		const refresh = (event: StorageEvent) => {
			if (event.key !== LIBRARY_KEY && event.key !== null) return
			try { setLibrary(readLibrary(localStorage)) } catch (error) { setError(String(error)) }
		}
		window.addEventListener('storage', refresh)
		return () => window.removeEventListener('storage', refresh)
	}, [])

	const notebookRow = (item: Notebook, children?: React.ReactNode, expandable = false) => {
		const row = <SidebarMenuItem key={item.id}>
			{expandable && <CollapsibleTrigger asChild>
				<Button variant="ghost" size="icon" className="notebook-row-disclosure absolute z-10 size-7" disabled={!app} aria-label={`${expandedNotebook === item.id ? 'Hide' : 'Show'} pages in ${item.title}`}>
					<ChevronDown className={`size-4 transition-transform ${expandedNotebook === item.id ? '' : '-rotate-90'}`} />
				</Button>
			</CollapsibleTrigger>}
			<SidebarMenuButton className={expandable ? 'notebook-row-button notebook-row-expandable' : 'notebook-row-button'} isActive={active === item.id} onClick={() => selectNotebook(item.id)} disabled={!app} title={item.title}>
				{!expandable && <BookOpen />}<span>{item.title}</span>
			</SidebarMenuButton>
			<DropdownMenu><DropdownMenuTrigger asChild><SidebarMenuAction className="notebook-row-action" aria-label={`Options for ${item.title}`}><MoreHorizontal /></SidebarMenuAction></DropdownMenuTrigger>
				<DropdownMenuContent className="app-ui" align="start">
					<DropdownMenuItem onSelect={() => openName({ type: 'notebook', id: item.id }, item.title)}>Rename</DropdownMenuItem>
					<DropdownMenuItem onSelect={() => attempt(() => setLibrary(updateLibrary(localStorage, (items) => items.map((n) => n.id === item.id ? { ...n, pinned: !n.pinned } : n))))}>{item.pinned ? 'Unpin notebook' : 'Pin notebook'}</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			{expandable ? <CollapsibleContent>{children}</CollapsibleContent> : children}
		</SidebarMenuItem>
		return expandable ? <Collapsible key={item.id} asChild open={expandedNotebook === item.id} onOpenChange={(open) => selectNotebook(item.id, () => setExpandedNotebook(open ? item.id : null))}>{row}</Collapsible> : row
	}

	const ordered = library?.notebooks.toSorted((a, b) => Number(b.pinned) - Number(a.pinned))
	return <SidebarProvider defaultOpen={false} className="notebook-workspace" style={{ '--sidebar-width': '14rem' } as React.CSSProperties}>
		<Sidebar className="app-ui notebook-sidebar" aria-label="Notebook navigation">
			<NotebookNavigation>
			<SidebarHeader className="notebook-sidebar-header gap-4 p-4">
				<div className="flex min-w-0 items-center justify-between gap-2"><h2 className="text-base font-semibold">Notebooks</h2><CloseNotebooks /></div>
				<Button variant="outline" className="h-10 justify-start" disabled={!app} onClick={() => openName({ type: 'create' })}><Plus />New notebook</Button>
			</SidebarHeader>
			<SidebarContent className="px-4 py-2">
				<SidebarGroup className="p-0"><SidebarMenu>{ordered?.map((item) => notebookRow(item,
						active === item.id && app ? <SidebarMenuSub className="notebook-pages">
							{pages.map((page) => <SidebarMenuSubItem key={page.id} className="group/page relative">
								<SidebarMenuSubButton asChild isActive={currentPage === page.id} className="notebook-page-button"><button type="button" onClick={() => attempt(() => { checkpoint(); app.editor.setCurrentPage(page.id) })}><File className="size-4" /><span>{page.name}</span></button></SidebarMenuSubButton>
								<Button variant="ghost" size="icon" className="notebook-page-action absolute size-7" aria-label={`Rename ${page.name}`} onClick={() => openName({ type: 'page', id: page.id }, page.name)}><MoreHorizontal className="size-4" /></Button>
							</SidebarMenuSubItem>)}
							<SidebarMenuSubItem><SidebarMenuSubButton asChild className="notebook-page-button"><button type="button" onClick={addPage}><Plus className="size-4" /><span>New page</span></button></SidebarMenuSubButton></SidebarMenuSubItem>
						</SidebarMenuSub> : null, true
					))}</SidebarMenu></SidebarGroup>
			</SidebarContent>
			<SidebarFooter className="p-4 text-xs text-muted-foreground">Saved on this device</SidebarFooter>
			</NotebookNavigation>
		</Sidebar>
		<main className="notebook-stage">
			<WorkspaceBar title={notebook?.title} app={app} />
			{error && <div className="app-ui notebook-storage-error"><Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert></div>}
			{notebook && <Editor key={notebook.id} notebook={notebook} onReady={onReady} onNewNotebook={() => openName({ type: 'create' })} />}
		</main>
		<Dialog open={dialog !== null} onOpenChange={(open) => { if (!open) setDialog(null) }}>
			<DialogContent className="app-ui sm:max-w-md"><form onSubmit={saveName} className="space-y-6">
				<DialogHeader><DialogTitle>{dialog?.type === 'create' ? 'New notebook' : dialog?.type === 'page' ? 'Rename page' : 'Rename notebook'}</DialogTitle><DialogDescription>{dialog?.type === 'page' ? 'Give this page a name.' : 'Keep related work in one notebook.'}</DialogDescription></DialogHeader>
				<div className="space-y-2"><label htmlFor="notebook-name" className="block text-sm font-medium">Name</label>
				<Input id="notebook-name" aria-label="Name" autoFocus value={name} maxLength={100} placeholder={dialog?.type === 'page' ? 'Page name' : 'Notebook name'} onChange={(event) => setName(event.target.value)} /></div>
				<DialogFooter><Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button><Button type="submit" disabled={!name.trim()}>{dialog?.type === 'create' ? 'Create notebook' : 'Save'}</Button></DialogFooter>
			</form></DialogContent>
		</Dialog>
	</SidebarProvider>
}
function CloseNotebooks() {
	const { isMobile, toggleSidebar } = useSidebar()
	return <Button type="button" variant="ghost" size="icon-sm" aria-label="Close notebooks" onClick={() => {
		toggleSidebar()
		if (!isMobile) requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.workspace-notebook')?.focus())
	}}><X /></Button>
}

function NotebookNavigation({ children }: { children: React.ReactNode }) {
	const { open, isMobile } = useSidebar()
	return <div className="flex h-full min-h-0 flex-col" inert={!isMobile && !open}>{children}</div>
}

function WorkspaceBar({ title, app }: { title?: string; app: TldrawAgentApp | null }) {
	const agent = app?.agents.getAgent()
	const lessonsOpen = useValue('study workspace lessons open', () => !!agent?.teaching.getPanel(), [agent])
	const { open, openMobile, isMobile, toggleSidebar } = useSidebar()
	return <header className="app-ui workspace-bar">
		<Button type="button" variant="ghost" className="workspace-notebook" aria-label={`Notebooks. Current notebook: ${title ?? 'Socratica'}`}
			aria-expanded={isMobile ? openMobile : open} onClick={toggleSidebar}>
			<span className="truncate">{title ?? 'Socratica'}</span>
			<ChevronDown className="size-3.5 opacity-65" />
		</Button>
		<div className="workspace-actions">
			<CanvasLabMenu editor={app?.editor} />
			<Button type="button" variant={lessonsOpen ? 'secondary' : 'ghost'} className="workspace-lessons" disabled={!agent}
				aria-expanded={lessonsOpen} aria-controls={lessonsOpen ? 'lesson-library' : undefined}
				onClick={() => lessonsOpen ? agent?.teaching.closeLibrary() : agent?.teaching.openLibrary()}>
				<BookOpenText /> Lessons
			</Button>
		</div>
	</header>
}
