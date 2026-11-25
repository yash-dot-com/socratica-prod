import { ArrowRight, BookOpen, CircleHelp, Ellipsis, Pin, Plus, Search, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Notebook } from '../notebooks/library'
import { PREVIEW_EVENT, readLessonTitles, readNotebookPreview, type NotebookPreview } from '../notebooks/previews'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu'

const PALETTES = ['pine', 'indigo', 'ochre', 'berry', 'blue', 'clay'] as const
function getPalette(id: string) {
	let hash = 0
	for (const character of id) hash = (Math.imul(31, hash) + character.charCodeAt(0)) >>> 0
	return PALETTES[hash % PALETTES.length]
}

export function LibraryMark() {
	return <span className="library-mark" aria-hidden="true"><i /><i /><i /></span>
}

interface ShelfProps {
	notebooks: Notebook[]
	recent?: Notebook
	onOpen(id: string): void
	onCreate(): void
	onRename(notebook: Notebook): void
	onPin(notebook: Notebook): void
	onSettings?(): void
	focusBook?: string
}

export function NotebookShelf({ notebooks, recent, onOpen, onCreate, onRename, onPin, onSettings, focusBook }: ShelfProps) {
	const [query, setQuery] = useState('')
	const heading = useRef<HTMLHeadingElement>(null)
	const shelf = useRef<HTMLElement>(null)
	const search = useRef<HTMLInputElement>(null)
	const matches = useMemo(() => {
		const term = query.trim().toLowerCase()
		return notebooks.filter((notebook) => !term || notebook.title.toLowerCase().includes(term) ||
			readLessonTitles(notebook.id).some((title) => title.toLowerCase().includes(term)))
			.toSorted((a, b) => Number(b.pinned) - Number(a.pinned))
	}, [notebooks, query])
	useEffect(() => {
		if (!focusBook) return
		const book = [...(shelf.current?.querySelectorAll<HTMLButtonElement>('[data-book]') ?? [])].find((button) => button.dataset.book === focusBook)
		;(book ?? heading.current)?.focus({ preventScroll: !book })
	}, [focusBook])

	return <main className="app-ui library-home" ref={shelf}>
		<header className="library-top"><div className="library-inner">
			<span className="library-brand"><LibraryMark />Socratica</span>
			{onSettings && <button type="button" className="library-settings" onClick={onSettings}><SlidersHorizontal size={17} /> <span>Study settings</span></button>}
		</div></header>
		<div className="library-inner library-main">
			<div className="library-title-row">
				<h1 tabIndex={-1} ref={heading}>Your library</h1>
				<button type="button" className="library-primary" onClick={onCreate}><Plus size={18} /> New notebook</button>
			</div>
			<ResumeBanner notebook={recent} onOpen={onOpen} />
			<section className="library-shelf" aria-labelledby="shelf-heading">
				<div className="library-shelf-heading">
					<h2 id="shelf-heading">Notebooks <span>{notebooks.length}</span></h2>
					<div className="library-search"><Search size={16} aria-hidden="true" />
						<input ref={search} type="search" aria-label="Search notebooks and lessons" placeholder="Find a notebook or lesson" value={query} onChange={(event) => setQuery(event.target.value)} />
						{query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(''); search.current?.focus() }}><X size={15} /></button>}
					</div>
				</div>
				{matches.length ? <ul className="library-books">{matches.map((notebook) =>
					<NotebookBook key={notebook.id} notebook={notebook} onOpen={onOpen} onRename={onRename} onPin={onPin} />)}</ul>
					: <div className="library-empty" role="status"><Search size={24} /><h3>No notebooks found</h3><p>Try another notebook or lesson name.</p>
						<button type="button" onClick={() => { setQuery(''); search.current?.focus() }}>Clear search</button></div>}
			</section>
		</div>
	</main>
}

function ResumeBanner({ notebook, onOpen }: { notebook?: Notebook; onOpen(id: string): void }) {
	const lessons = notebook ? readLessonTitles(notebook.id) : []
	return <section className="library-resume" aria-label={notebook ? 'Continue studying' : 'Welcome to your library'}>
		<div className="library-resume-copy">
			{notebook ? <>
				<p className="library-resume-label">Pick up where you left off</p>
				<h2>{notebook.title}</h2>
				{lessons[0] && <p className="library-resume-note">{lessons[0]}</p>}
				<button type="button" onClick={() => onOpen(notebook.id)}>Continue studying <ArrowRight size={17} /></button>
			</> : <>
				<h2>A place for everything<br />you’re learning.</h2>
				<p>Open a notebook to draw, ask questions, and save the lessons you want to revisit.</p>
			</>}
		</div>
		<div className="library-stack" aria-hidden="true"><i /><i /><i /><span><BookOpen size={36} strokeWidth={1.25} /></span></div>
	</section>
}

function NotebookBook({ notebook, onOpen, onRename, onPin }: Pick<ShelfProps, 'onOpen' | 'onRename' | 'onPin'> & { notebook: Notebook }) {
	const [preview, setPreview] = useState<NotebookPreview>()
	const [image, setImage] = useState<string>()
	const lessons = readLessonTitles(notebook.id)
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
					<span className="library-book-cover-art"><i /><i /><BookOpen size={33} strokeWidth={1.35} /></span>
					<strong>{notebook.title}</strong>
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
	const matches = notebooks.filter((notebook) => notebook.title.toLowerCase().includes(query.trim().toLowerCase()))
		.toSorted((a, b) => Number(b.id === active) - Number(a.id === active) || Number(b.pinned) - Number(a.pinned))
	return <div className="notebook-switcher">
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
