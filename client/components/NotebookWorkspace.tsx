import { ComponentType, FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { BookOpen, ChevronDown, File, MoreHorizontal, Plus } from 'lucide-react'
import { PageRecordType, TLPageId, useValue } from 'tldraw'
import { TldrawAgentApp } from '../agent/TldrawAgentApp'
import { ACTIVE_KEY, LIBRARY_KEY, Notebook, NotebookLibrary, readLibrary, updateLibrary } from '../notebooks/library'
import { Alert, AlertDescription } from './ui/alert'
import { Button } from './ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu'
import { Input } from './ui/input'
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarHeader, SidebarMenu, SidebarMenuAction, SidebarMenuButton, SidebarMenuItem, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem, SidebarProvider, SidebarTrigger, useSidebar } from './ui/sidebar'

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
					<DropdownMenuItem onSelect={() => attempt(() => setLibrary(updateLibrary(localStorage, (items) => items.map((n) => n.id === item.id ? { ...n, pinned: !n.pinned } : n))))}>{item.pinned ? 'Unpin chat' : 'Pin chat'}</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			{expandable ? <CollapsibleContent>{children}</CollapsibleContent> : children}
		</SidebarMenuItem>
		return expandable ? <Collapsible key={item.id} asChild open={expandedNotebook === item.id} onOpenChange={(open) => selectNotebook(item.id, () => setExpandedNotebook(open ? item.id : null))}>{row}</Collapsible> : row
	}

	return <SidebarProvider className="notebook-workspace" style={{ '--sidebar-width': '15rem' } as React.CSSProperties}>
		<Sidebar className="app-ui notebook-sidebar" aria-label="Notebook navigation">
			<SidebarHeader className="notebook-sidebar-header gap-4 p-4">
				<div className="flex h-9 min-w-0 items-center justify-between"><span className="text-xl font-semibold tracking-tight">Socratica<span className="text-blue-600">.</span></span><SidebarTrigger className="size-9 md:hidden" /></div>
				<Button variant="outline" className="h-10 justify-start" disabled={!app} onClick={() => openName({ type: 'create' })}><Plus />New notebook</Button>
			</SidebarHeader>
			<SidebarContent className="gap-4 px-4 py-2">
				<SidebarGroup className="p-0"><Collapsible defaultOpen className="group/pinned">
					<CollapsibleTrigger asChild><Button variant="ghost" className="notebook-section-trigger mb-1 w-full justify-start text-xs text-muted-foreground">Pinned chats<ChevronDown className="ml-auto size-4 transition-transform group-data-[state=closed]/pinned:-rotate-90" /></Button></CollapsibleTrigger>
					<CollapsibleContent><SidebarMenu>{library?.notebooks.filter((n) => n.pinned).map((item) => notebookRow(item))}</SidebarMenu>
						{!library?.notebooks.some((n) => n.pinned) && <p className="px-2 py-2 text-xs text-muted-foreground">No pinned chats</p>}
					</CollapsibleContent>
				</Collapsible></SidebarGroup>
				<SidebarGroup className="p-0"><Collapsible defaultOpen className="group/notebooks">
					<CollapsibleTrigger asChild><Button variant="ghost" className="notebook-section-trigger mb-1 w-full justify-start text-xs text-muted-foreground">Notebooks<ChevronDown className="ml-auto size-4 transition-transform group-data-[state=closed]/notebooks:-rotate-90" /></Button></CollapsibleTrigger>
					<CollapsibleContent><SidebarMenu>{library?.notebooks.map((item) => notebookRow(item,
						active === item.id && app ? <SidebarMenuSub className="notebook-pages">
							{pages.map((page) => <SidebarMenuSubItem key={page.id} className="group/page relative">
								<SidebarMenuSubButton asChild isActive={currentPage === page.id} className="notebook-page-button"><button type="button" onClick={() => attempt(() => { checkpoint(); app.editor.setCurrentPage(page.id) })}><File className="size-4" /><span>{page.name}</span></button></SidebarMenuSubButton>
								<Button variant="ghost" size="icon" className="notebook-page-action absolute size-7" aria-label={`Rename ${page.name}`} onClick={() => openName({ type: 'page', id: page.id }, page.name)}><MoreHorizontal className="size-4" /></Button>
							</SidebarMenuSubItem>)}
							<SidebarMenuSubItem><SidebarMenuSubButton asChild className="notebook-page-button"><button type="button" onClick={addPage}><Plus className="size-4" /><span>New page</span></button></SidebarMenuSubButton></SidebarMenuSubItem>
						</SidebarMenuSub> : null, true
					))}</SidebarMenu></CollapsibleContent>
				</Collapsible></SidebarGroup>
			</SidebarContent>
			<SidebarFooter className="p-4 text-xs text-muted-foreground">Saved on this device</SidebarFooter>
		</Sidebar>
		<NavigationToggle />
		<main className="notebook-stage">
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
function NavigationToggle() {
	const { state, isMobile, openMobile } = useSidebar()
	// Keep the desktop control mounted so its position animates with the sidebar.
	// The mobile sheet has its own trigger inside the modal's focus scope.
	if (isMobile && openMobile) return null
	return <div className="app-ui notebook-navigation-toggle" data-sidebar-open={!isMobile && state === 'expanded'}><SidebarTrigger /></div>
}
