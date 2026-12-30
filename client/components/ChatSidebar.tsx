import { Add01Icon, ArrowDown01Icon, MoreHorizontalIcon, Search01Icon, Settings02Icon, SidebarLeftIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { memo, type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { PageRecordType, react, useEditor, useValue } from 'tldraw'
import type { TldrawAgentApp } from '../agent/TldrawAgentApp'
import { ACTIVE_KEY } from '../notebooks/library'
import { chatKey, chatTitle, openSession, saveChatChanges, type StudySession } from '../notebooks/sessions'
import type { NotebookEditorProps } from './NotebookWorkspace'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown-menu'
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from './ui/sheet'
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarInput, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from './ui/sidebar'

// Keep legacy boards and lesson replays reachable without exposing another chat's board.
export function ChatBoardMenu() {
	const editor = useEditor()
	const page = useValue('active board', () => editor.getCurrentPage(), [editor])
	const pages = useValue('chat boards', () => editor.getPages().filter(item =>
		item.meta.chatId === page.meta.chatId), [editor, page.meta.chatId])
	if (pages.length < 2) return null
	return <div className="app-ui pointer-events-auto flex items-center">
		<DropdownMenu>
			<DropdownMenuTrigger render={<Button type="button" variant="ghost" />}>Boards<HugeiconsIcon icon={ArrowDown01Icon} /></DropdownMenuTrigger>
			<DropdownMenuContent className="app-ui chat-board-menu">
				{pages.map(item => <DropdownMenuItem key={item.id} aria-current={item.id === page.id || undefined}
					onClick={() => editor.setCurrentPage(item.id)}>{item.name}</DropdownMenuItem>)}
			</DropdownMenuContent>
		</DropdownMenu>
	</div>
}

type RowActions = {
	select(chat: StudySession): void
	rename(chat: StudySession): void
	remove(chat: StudySession): void
	update(chat: StudySession, patch: Partial<StudySession>): void
}

const ChatRow = memo(function ChatRow({ chat, selected, actions }: {
	chat: StudySession; selected: boolean; actions: RefObject<RowActions>
}) {
	const title = chat.title || 'Untitled chat'
	return <SidebarMenuItem>
		<SidebarMenuButton type="button" size="lg" title={title} isActive={selected}
			aria-current={selected ? 'page' : undefined} onClick={() => actions.current.select(chat)}>
			<span>{title}</span>
		</SidebarMenuButton>
		<DropdownMenu>
			<DropdownMenuTrigger aria-label={`More options for ${title}`} render={<Button type="button" variant="ghost" size="icon-lg" className="chat-options" />}>
				<HugeiconsIcon icon={MoreHorizontalIcon} />
			</DropdownMenuTrigger>
			<DropdownMenuContent className="app-ui" align="end">
				<DropdownMenuItem onClick={() => actions.current.rename(chat)}>Rename</DropdownMenuItem>
				<DropdownMenuItem onClick={() => actions.current.update(chat, { pinned: !chat.pinned })}>{chat.pinned ? 'Unpin' : 'Pin'}</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem variant="destructive" onClick={() => actions.current.remove(chat)}>Delete chat</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	</SidebarMenuItem>
})

const batchSize = 40

type Props = Pick<NotebookEditorProps, 'active' | 'chats' | 'onChange'> & {
	app: TldrawAgentApp | null
	onSettings(): void
}

export function ChatSidebar({ app, active, chats, onChange, onSettings }: Props) {
	const { open, setOpen, openMobile, setOpenMobile, isMobile } = useSidebar()
	const desktop = !isMobile
	const [query, setQuery] = useState('')
	const [editing, setEditing] = useState<StudySession>()
	const [removing, setRemoving] = useState<StudySession>()
	const [pending, setPending] = useState<StudySession>()
	const [error, setError] = useState('')
	const list = useRef<HTMLDivElement>(null)
	const canStartNewChat = useValue('current chat has content', () => {
		if (!app) return false
		return Boolean(active.title || active.pinned || app.agents.getAgent()?.chat.getHistory().length
			|| app.editor.getCurrentPageShapeIds().size)
	}, [app, active.title, active.pinned])

	function commit(next: StudySession[], selected: StudySession) {
		try {
			saveChatChanges(localStorage, next)
			onChange(next, selected)
			setError('')
			return true
		} catch {
			setError('Couldn’t save chats. Free up local storage and try again.')
			return false
		}
	}

	function update(chat: StudySession, patch: Partial<StudySession>) {
		const updated = { ...chat, ...patch }
		return commit(chats.map(item => item === chat ? updated : item), active === chat ? updated : active)
	}

	useEffect(() => {
		if (!app || active.title) return
		const agent = app.agents.getAgent()!
		return react('name chat from first question', () => {
			const first = agent.chat.getHistory().find(item => item.type === 'prompt' && item.promptSource === 'user')
			if (first?.type !== 'prompt') return
			const title = chatTitle(first.userFacingMessage || first.agentFacingMessage || '')
			if (title) update(active, { title })
		})
	}, [app, active, chats])

	useLayoutEffect(() => {
		list.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
	}, [active.id, open, openMobile])

	function select(chat: StudySession, confirmed = false) {
		if (!app) return
		if (chatKey(chat) === chatKey(active)) { setOpenMobile(false); return }
		const agent = app.agents.getAgent()!
		if (!confirmed && (agent.requests.isGenerating() || agent.voice.getState().active)) {
			setPending(chat)
			return
		}
		const editor = app.editor
		const sameStore = chat.notebookId === active.notebookId
		if (sameStore && !chat.pageId && (editor.getIsReadonly() || editor.getPages().length >= editor.options.maxPages)) {
			setError('Can’t create a board here. Open an existing chat.')
			return
		}
		try {
			app.persistence.flush()
			if (confirmed) { agent.voice.stop(); agent.cancel() }
			const { next, selected } = openSession(chats, active, chat, editor.getCurrentPageId(), () => PageRecordType.createId())
			if (!sameStore) localStorage.setItem(ACTIVE_KEY, selected.notebookId)
			if (!commit(next, selected)) {
				if (!sameStore) localStorage.setItem(ACTIVE_KEY, active.notebookId)
				return
			}
			setQuery('')
			setOpenMobile(false)
		} catch {
			setError('Couldn’t save this chat. Check local storage and try again.')
		}
	}

	function deleteChat(chat: StudySession) {
		if (!app) return
		const key = chatKey(chat)
		const next = chats.filter(item => chatKey(item) !== key)
		let selected = active
		try {
			if (key === chatKey(active)) {
				const replacement = next.find(item => item.notebookId === active.notebookId) ?? next[0]
				selected = replacement ? { ...replacement, openedAt: Date.now() } : {
					notebookId: active.notebookId, id: crypto.randomUUID(), title: '',
					openedAt: Date.now(), pageId: PageRecordType.createId(),
				}
				if (replacement) next[next.indexOf(replacement)] = selected
				else next.push(selected)
			}
			saveChatChanges(localStorage, next, chat)
			if (key === chatKey(active)) {
				const agent = app.agents.getAgent()!
				agent.voice.stop()
				agent.cancel()
			}
			if (selected.notebookId !== active.notebookId) localStorage.setItem(ACTIVE_KEY, selected.notebookId)
			// Dispose the old agent before erasing its final autosave.
			flushSync(() => {
				onChange(next, selected)
				setRemoving(undefined)
				setError('')
			})
			localStorage.removeItem(`${key}:state`)
		} catch {
			setError('Couldn’t finish deleting this chat. Reload and try again.')
		}
	}

	// Keep row callbacks current without rebuilding every menu on chat switches.
	const actions = useRef<RowActions>({ select, rename: setEditing, remove: setRemoving, update })
	useLayoutEffect(() => { actions.current = { select, rename: setEditing, remove: setRemoving, update } })
	const [limit, setLimit] = useState(batchSize)
	const filter = query.trim().toLowerCase()
	const matches = chats.filter(chat => (chat.title || 'Untitled chat').toLowerCase().includes(filter))
		.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
	const visibleCount = Math.max(limit, matches.indexOf(active) + 1)
	const showMore = () => setLimit(visibleCount + batchSize)
	const visible = matches.slice(0, visibleCount)
	const groups = filter ? [['Search results', visible] as const] : [
		['Pinned', visible.filter(chat => chat.pinned)] as const,
		['Recent', visible.filter(chat => !chat.pinned)] as const,
	]
	const toggle = (label: 'Open chats' | 'Close chats') => <Button type="button" variant="ghost" size="icon-lg" className="chat-sidebar-toggle"
		aria-label={label} title={label} aria-expanded={desktop ? open : undefined}
		onClick={desktop ? () => setOpen(!open) : undefined}>
		<span className="chat-toggle-frame" aria-hidden="true">
			<span className="chat-toggle-face"><HugeiconsIcon icon={SidebarLeftIcon} strokeWidth={1.8} /></span>
		</span>
	</Button>
	const content = <Sidebar collapsible="none" className="app-ui chat-sidebar" role="navigation" aria-label="Chats"
		data-collapsed={desktop && !open || undefined}>
		<SidebarHeader>
			<div className="chat-sidebar-heading">
				{desktop ? toggle(open ? 'Close chats' : 'Open chats') : <SheetClose render={toggle('Close chats')} />}
				<h2>Chats</h2>
			</div>
			<Button type="button" className="chat-new" variant="ghost" disabled={!canStartNewChat} onClick={() => select({
				notebookId: active.notebookId, id: crypto.randomUUID(), title: '', openedAt: Date.now(),
			})}><HugeiconsIcon icon={Add01Icon} aria-hidden="true" />New chat</Button>
			<label className="chat-search">
				<HugeiconsIcon icon={Search01Icon} aria-hidden="true" />
				<SidebarInput type="search" aria-label="Search chats" placeholder="Search chats" value={query} onChange={event => { setQuery(event.target.value); setLimit(batchSize) }} />
			</label>
		</SidebarHeader>
		{error && <p role="alert" className="text-destructive">{error}</p>}
		<SidebarContent ref={list} onScroll={event => {
			const { scrollTop, clientHeight, scrollHeight } = event.currentTarget
			if (visibleCount < matches.length && scrollTop + clientHeight * 2 >= scrollHeight) showMore()
		}}>
			{!matches.length && <p role="status" className="text-muted-foreground">{filter ? 'No chats match your search.' : 'No chats yet.'}</p>}
			{groups.map(([name, rows]) => rows.length > 0 && <section key={name}>
				<h3>{name}</h3>
				<SidebarMenu aria-label={name}>
					{rows.map(chat => <ChatRow key={chatKey(chat)} chat={chat}
						selected={chat === active} actions={actions} />)}
				</SidebarMenu>
			</section>)}
			{visibleCount < matches.length && <Button type="button" variant="ghost" onClick={showMore}>Show more chats</Button>}
		</SidebarContent>
		<SidebarFooter>
			<Button type="button" variant="ghost" size="lg" className="chat-settings" disabled={!app}
				aria-haspopup="dialog" onClick={onSettings}>
				<HugeiconsIcon icon={Settings02Icon} aria-hidden="true" />Settings
			</Button>
		</SidebarFooter>
	</Sidebar>

	return <>
		{desktop ? content : <Sheet open={openMobile} onOpenChange={setOpenMobile}>
			<div className="app-ui chat-edge-tab"><SheetTrigger render={toggle('Open chats')} /></div>
			<SheetContent side="left" showCloseButton={false} className="app-ui chat-sheet">
				<SheetTitle className="sr-only">Chats</SheetTitle>{content}
			</SheetContent>
		</Sheet>}
		<Dialog open={!!removing} onOpenChange={value => { if (!value) setRemoving(undefined) }}>
			<DialogContent className="app-ui chat-dialog">
				<DialogTitle>Delete chat?</DialogTitle>
				<DialogDescription>Delete “{removing?.title || 'Untitled chat'}” and its boards from this device? This can’t be undone.</DialogDescription>
				{error && <p role="alert" className="text-destructive">{error}</p>}
				<div className="flex justify-end gap-2">
					<Button type="button" autoFocus variant="outline" onClick={() => setRemoving(undefined)}>Cancel</Button>
					<Button type="button" variant="destructive" disabled={!app} onClick={() => removing && deleteChat(removing)}>Delete chat</Button>
				</div>
			</DialogContent>
		</Dialog>
		<Dialog open={!!editing} onOpenChange={value => { if (!value) setEditing(undefined) }}>
			<DialogContent className="app-ui chat-dialog">
				<DialogTitle>Rename chat</DialogTitle>
				{error && <p role="alert" className="text-destructive">{error}</p>}
				{editing && <form onSubmit={event => {
					event.preventDefault()
					const title = chatTitle(String(new FormData(event.currentTarget).get('title')))
					const current = chats.find(chat => chatKey(chat) === chatKey(editing))
					if (title && current && update(current, { title })) setEditing(undefined)
				}}>
					<SidebarInput autoFocus required pattern=".*\S.*" name="title" aria-label="Chat title" defaultValue={editing.title} maxLength={80} />
					<div className="flex justify-end gap-2">
						<Button type="button" variant="outline" onClick={() => setEditing(undefined)}>Cancel</Button>
						<Button type="submit">Save</Button>
					</div>
				</form>}
			</DialogContent>
		</Dialog>
		<Dialog open={!!pending} onOpenChange={value => { if (!value) setPending(undefined) }}>
			<DialogContent className="app-ui chat-dialog">
				<DialogTitle>Switch chats?</DialogTitle>
				<DialogDescription>This stops the current reply or voice session. Your chat and board will be saved.</DialogDescription>
				<div className="flex justify-end gap-2">
					<Button type="button" autoFocus variant="outline" onClick={() => setPending(undefined)}>Stay here</Button>
					<Button type="button" onClick={() => { if (pending) select(pending, true); setPending(undefined) }}>Stop and switch</Button>
				</div>
			</DialogContent>
		</Dialog>
	</>
}
