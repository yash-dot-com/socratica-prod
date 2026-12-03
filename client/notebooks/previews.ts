import { useEffect, useState } from 'react'
import type { Editor } from 'tldraw'
import { boardKey } from './library'
import { renderBoardPreview } from './boardPreviewImage'

interface CachedPreview { revision: string; blob: Blob | null }
const readyEvent = 'socratica:notebook-preview-ready'
const revisionKey = (id: string) => `socratica:board-preview:${id}:revision`

async function cachedPreview(id: string, value?: CachedPreview): Promise<CachedPreview | undefined> {
	const open = indexedDB.open('socratica-notebook-previews', 1)
	open.onupgradeneeded = () => { open.result.createObjectStore('previews') }
	const db = await new Promise<IDBDatabase>((resolve, reject) => {
		open.onsuccess = () => resolve(open.result)
		open.onerror = () => reject(open.error)
	})
	try {
		return await new Promise<CachedPreview | undefined>((resolve, reject) => {
			const tx = db.transaction('previews', value ? 'readwrite' : 'readonly')
			const store = tx.objectStore('previews')
			const request = value ? store.put(value, id) : store.get(id)
			tx.oncomplete = () => resolve(value ?? request.result as CachedPreview | undefined)
			tx.onabort = () => reject(tx.error)
			tx.onerror = () => reject(tx.error)
		})
	} finally { db.close() }
}

function revisionOf(id: string) {
	return localStorage.getItem(revisionKey(id)) || ''
}

function publish(id: string) {
	window.dispatchEvent(new CustomEvent(readyEvent, { detail: id }))
	try { localStorage.setItem(readyEvent, JSON.stringify([id, crypto.randomUUID()])) } catch { /* The image is already stored. */ }
}

async function save(id: string, revision: string, blob: Blob | null) {
	if (revisionOf(id) !== revision) return
	await cachedPreview(id, { revision, blob })
	publish(id)
}

interface LivePreview { id: string; capture: () => Promise<void> }
const live = new WeakMap<Editor, LivePreview>()

// Only board edits and page switches schedule an export. Panning, zooming and selection stay cheap.
export function watchNotebookPreview(editor: Editor, id: string) {
	let timer: ReturnType<typeof setTimeout> | undefined
	let dirty = false
	let disposed = false
	let processing: Promise<void> | undefined
	let currentPage = editor.getCurrentPageId()
	function capture(): Promise<void> {
		clearTimeout(timer)
		if (processing) return processing.then(() => dirty && !disposed ? capture() : undefined)
		if (!dirty || disposed || editor.isDisposed) return Promise.resolve()
		dirty = false
		processing = (async () => {
			const revision = revisionOf(id)
			const blob = await renderBoardPreview(editor)
			if (!disposed) await save(id, revision, blob)
		})().catch(() => { /* Previews are optional; the actual board is saved by tldraw. */ })
			.finally(() => { processing = undefined })
		return processing
	}
	function schedule() {
		if (!dirty) {
			try { localStorage.setItem(revisionKey(id), crypto.randomUUID()) } catch { /* Saving the board takes priority. */ }
		}
		dirty = true
		clearTimeout(timer)
		timer = setTimeout(() => { void capture() }, 1200)
	}
	const offDocument = editor.store.listen(schedule, { scope: 'document' })
	const offPage = editor.store.listen(() => {
		const next = editor.getCurrentPageId()
		if (next !== currentPage) { currentPage = next; schedule() }
	}, { scope: 'session' })
	live.set(editor, { id, capture })
	// The first capture also adopts notebooks last edited in an earlier version.
	schedule()
	return () => {
		disposed = true
		clearTimeout(timer)
		offDocument()
		offPage()
		live.delete(editor)
	}
}

export async function flushNotebookPreview(editor: Editor, id: string) {
	const watcher = live.get(editor)
	if (watcher?.id === id) return watcher.capture()
	try { await save(id, revisionOf(id), await renderBoardPreview(editor)) } catch { /* A preview failure must not block navigation. */ }
}

async function storedBoardExists(id: string) {
	const name = 'TLDRAW_DOCUMENT_v2' + boardKey(id)
	if (indexedDB.databases) return (await indexedDB.databases()).some(db => db.name === name)
	const knownNames = JSON.parse(localStorage.getItem('TLDRAW_DB_NAME_INDEX_v2') || '[]')
	return Array.isArray(knownNames) && knownNames.includes(name)
}

// A library can contain many old notebooks; only one temporary renderer is ever alive at a time.
let previousRender: Promise<unknown> = Promise.resolve()
async function readPreview(id: string, signal: AbortSignal): Promise<Blob | null> {
	const cached = await cachedPreview(id)
	const revision = revisionOf(id)
	if (cached?.revision === revision) return cached.blob
	signal.throwIfAborted()
	if (!(await storedBoardExists(id))) return null
	const render = previousRender.then(async () => {
		signal.throwIfAborted()
		const stored = await cachedPreview(id)
		if (stored?.revision === revision) return stored.blob
		const { renderStoredNotebook } = await import('./storedNotebookPreview')
		const blob = await renderStoredNotebook(id, signal)
		signal.throwIfAborted()
		await save(id, revision, blob)
		return blob
	})
	previousRender = render.catch(() => {})
	return render
}

export function useNotebookPreview(id: string): string | undefined {
	const [preview, setPreview] = useState<{ id: string; url: string }>()
	useEffect(() => {
		let url: string | undefined
		let counter = 0
		const abort = new AbortController()
		async function load() {
			const job = ++counter
			try {
				const blob = await readPreview(id, abort.signal)
				if (abort.signal.aborted || job !== counter) return
				if (url) URL.revokeObjectURL(url)
				url = blob ? URL.createObjectURL(blob) : undefined
				setPreview(url ? { id, url } : undefined)
			} catch { /* With unavailable storage the card remains a plain notebook. */ }
		}
		const onReady = (event: Event) => { if ((event as CustomEvent<string>).detail === id) void load() }
		const onStorage = (event: StorageEvent) => {
			if (event.key === readyEvent && event.newValue) {
				try { if (JSON.parse(event.newValue)[0] === id) void load() } catch { /* Ignore incomplete notifications. */ }
			}
		}
		void load()
		const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) void load() }
		window.addEventListener('pageshow', onPageShow)
		window.addEventListener(readyEvent, onReady)
		window.addEventListener('storage', onStorage)
		return () => {
			abort.abort()
			if (url) URL.revokeObjectURL(url)
			window.removeEventListener('pageshow', onPageShow)
			window.removeEventListener(readyEvent, onReady)
			window.removeEventListener('storage', onStorage)
		}
	}, [id])
	return preview?.id === id ? preview.url : undefined
}
