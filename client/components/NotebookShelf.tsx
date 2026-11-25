import { BookOpen, CircleHelp, Ellipsis, Pin, Plus, Search, Settings, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Notebook } from '../notebooks/library'
import { PREVIEW_EVENT, readLessonTitles, readNotebookPreview, type NotebookPreview } from '../notebooks/previews'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu'

const PALETTES = ['ink', 'graphite', 'slate'] as const
function getPalette(id: string) {
	let hash = 0
	for (const character of id) hash = (Math.imul(31, hash) + character.charCodeAt(0)) >>> 0
	return PALETTES[hash % PALETTES.length]
}

interface ShelfProps {
	notebooks: Notebook[]
	onOpen(id: string): void
	onCreate(): void
	onRename(notebook: Notebook): void
	onPin(notebook: Notebook): void
	onSettings?(): void
	focusBook?: string
}

export function NotebookShelf({ notebooks, onOpen, onCreate, onRename, onPin, onSettings, focusBook }: ShelfProps) {
	const [query, setQuery] = useState('')
	const heading = useRef<HTMLHeadingElement>(null)
	const shelf = useRef<HTMLElement>(null)
	const search = useRef<HTMLInputElement>(null)
	const entries = useMemo(() => notebooks.map((notebook) => ({ notebook, lessons: readLessonTitles(notebook.id) })), [notebooks])
	const matches = useMemo(() => {
		const term = query.trim().toLowerCase()
		return entries.filter(({ notebook, lessons }) => !term || notebook.title.toLowerCase().includes(term) ||
			lessons.some((title) => title.toLowerCase().includes(term)))
			.toSorted((a, b) => Number(b.notebook.pinned) - Number(a.notebook.pinned))
	}, [entries, query])
	useEffect(() => {
		if (!focusBook) return
		if (focusBook === 'library-settings') { shelf.current?.querySelector<HTMLButtonElement>('.library-settings')?.focus(); return }
		const book = [...(shelf.current?.querySelectorAll<HTMLButtonElement>('[data-book]') ?? [])].find((button) => button.dataset.book === focusBook)
		;(book ?? heading.current)?.focus({ preventScroll: !book })
	}, [focusBook])

	return <main className="app-ui library-home" ref={shelf}>
			<header className="library-top"><div className="library-inner library-toolbar">
				<h1 tabIndex={-1} ref={heading}>Library</h1>
				<div className="library-tools">
					<div className="library-search"><Search size={16} aria-hidden="true" />
						<input ref={search} type="search" aria-label="Search notebooks and lessons" placeholder="Find a notebook or lesson" value={query} onChange={(event) => setQuery(event.target.value)} />
						{query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(''); search.current?.focus() }}><X size={15} /></button>}
					</div>
					<button type="button" className="library-primary" onClick={onCreate}><Plus size={16} /> New notebook</button>
					{onSettings && <button type="button" className="library-settings" onClick={onSettings} aria-label="Study settings" title="Study settings"><Settings size={17} /></button>}
				</div>
			</div></header>
		<div className="library-inner library-main">
			<section className="library-shelf" aria-label="Notebooks">
				<p className="library-count" aria-live="polite">{matches.length} {matches.length === 1 ? 'notebook' : 'notebooks'}</p>
				{matches.length ? <ul className="library-books">{matches.map(({ notebook, lessons }) =>
					<NotebookBook key={notebook.id} notebook={notebook} lessons={lessons} onOpen={onOpen} onRename={onRename} onPin={onPin} />)}</ul>
					: <div className="library-empty" role="status"><Search size={24} /><h3>No notebooks found</h3><p>Try another notebook or lesson name.</p>
						<button type="button" onClick={() => { setQuery(''); search.current?.focus() }}>Clear search</button></div>}
			</section>
		</div>
	</main>
}

function NotebookBook({ notebook, lessons, onOpen, onRename, onPin }: Pick<ShelfProps, 'onOpen' | 'onRename' | 'onPin'> & { notebook: Notebook; lessons: string[] }) {
	const [preview, setPreview] = useState<NotebookPreview>()
	const [image, setImage] = useState<string>()
	useEffect(() => {
		let alive = true
		const read = () => void readNotebookPreview(notebook.id).then((result) => { if (alive) setPreview(result) })
		const refresh = (event: Event) => { if ((event as CustomEvent).detail === notebook.id) read() }
		read()
		window.addEventListener(PREVIEW_EVENT, refresh)
		return () => { alive = false; window.removeEventListener(PREVIEW_EVENT, refresh) }
	}, [notebook.id])
	useEffect(() => {
		const url = preview?.picture && URL.createObjectURL(preview.picture)
		setImage(url)
		return () => { if (url) URL.revokeObjectURL(url) }
	}, [preview?.picture])
	const notes = lessons.length ? lessons : preview?.pages.filter((page) => page !== 'Page 1') ?? []
	const descriptionId = `preview-${notebook.id}`
	return <li className="library-book" data-palette={getPalette(notebook.id)}>
		<button type="button" className="library-book-open" data-book={notebook.id} aria-label={`Open ${notebook.title}`} aria-describedby={descriptionId} onClick={() => onOpen(notebook.id)}>
			<span className="library-book-object" aria-hidden="true">
				<span className="library-book-paper">
					{image ? <img src={image} alt="" loading="lazy" /> : <span className="library-page-lines"><i /><i /><i /></span>}
					<span className="library-book-preview-text">{notes.length ? notes.slice(0, 2).map((note) => <span key={note}>{note}</span>) : image ? 'Board preview' : 'Open to view your pages'}</span>
				</span>
				<span className="library-book-cover">
					{notebook.pinned && <Pin className="library-book-pin" size={14} />}
					<BookOpen className="library-book-glyph" size={23} strokeWidth={1.5} />
					<span className="library-book-rules"><i /><i /></span>
				</span>
			</span>
			<span className="library-book-caption"><strong>{notebook.title}</strong><span>{lessons.length ? `${lessons.length} ${lessons.length === 1 ? 'lesson' : 'lessons'}`
				: preview?.pages.length ? `${preview.pages.length} ${preview.pages.length === 1 ? 'page' : 'pages'}` : 'Notebook'}</span></span>
		</button>
		<span id={descriptionId} className="sr-only">{[notebook.pinned ? 'Pinned' : '', ...notes.slice(0, 2)].filter(Boolean).join('. ')}</span>
		<DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="library-book-options" aria-label={`Options for ${notebook.title}`}><Ellipsis size={19} /></button></DropdownMenuTrigger>
			<DropdownMenuContent className="app-ui" align="end">
				<DropdownMenuItem onSelect={() => onRename(notebook)}>Rename</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => onPin(notebook)}><Pin />{notebook.pinned ? 'Unpin' : 'Pin to top'}</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	</li>
}

export function NotebookSwitcher({ notebooks, active, onOpen }: { notebooks: Notebook[]; active: string; onOpen(id: string): void }) {
	const [query, setQuery] = useState('')
	const term = query.trim().toLowerCase()
	const matches = notebooks.filter((notebook) => notebook.title.toLowerCase().includes(term))
		.toSorted((a, b) => Number(b.title.toLowerCase() === term) - Number(a.title.toLowerCase() === term)
			|| Number(b.id === active) - Number(a.id === active) || Number(b.pinned) - Number(a.pinned))
	return <div className="notebook-switcher" onKeyDown={(event) => {
		if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
		const choices = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('li button'))
		if (!choices.length) return
		event.preventDefault()
		const index = choices.indexOf(event.target as HTMLButtonElement)
		const next = event.key === 'ArrowDown' ? (index + 1) % choices.length
			: index <= 0 ? choices.length - 1 : index - 1
		choices[next].focus()
	}}>
		<form onSubmit={(event) => { event.preventDefault(); if (matches[0]) onOpen(matches[0].id) }}>
			<label className="library-search"><Search size={16} aria-hidden="true" /><input autoFocus type="search" aria-label="Find a notebook" placeholder="Find a notebook" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
		</form>
		{matches.length ? <ul>{matches.map((notebook) => <li key={notebook.id}>
			<button type="button" onClick={() => onOpen(notebook.id)} aria-current={notebook.id === active ? 'true' : undefined}>
				<BookOpen size={17} aria-hidden="true" /><span>{notebook.title}</span>{notebook.id === active && <small>Open now</small>}{notebook.id !== active && notebook.pinned && <Pin size={14} aria-label="Pinned" />}
			</button>
		</li>)}</ul> : <p className="switcher-empty" role="status"><CircleHelp size={17} /> No notebooks match.</p>}
	</div>
}
