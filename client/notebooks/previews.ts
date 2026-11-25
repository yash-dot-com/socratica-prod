import { Box, type Editor, type TLShape } from 'tldraw'
import type { PersistedAppState } from '../agent/managers/AgentAppPersistenceManager'
import { conversationKey } from './library'

export const PREVIEW_EVENT = 'socratica:notebook-preview'
export interface NotebookPreview { pages: string[]; picture?: Blob }

export function readLessonTitles(id: string) {
	try {
		const value = JSON.parse(localStorage.getItem(`${conversationKey(id)}:state`) ?? 'null') as PersistedAppState | null
		const titles = Object.values(value?.agents ?? {}).flatMap((agent) =>
			(agent.lessonLibrary ?? []).map((lesson) => lesson.state.plan.title))
		return [...new Set(titles.filter((title): title is string => typeof title === 'string' && !!title.trim()))]
	} catch { return [] }
}

let database: Promise<IDBDatabase> | undefined
function getDatabase() {
	return database ??= new Promise((resolve, reject) => {
		const request = indexedDB.open('socratica-notebook-previews', 1)
		request.onupgradeneeded = () => request.result.createObjectStore('covers')
		request.onsuccess = () => {
			const db = request.result
			db.onversionchange = () => { db.close(); database = undefined }
			resolve(db)
		}
		request.onerror = () => reject(request.error)
	})
}

export async function readNotebookPreview(id: string): Promise<NotebookPreview | undefined> {
	try {
		const db = await getDatabase()
		return await new Promise((resolve, reject) => {
			const request = db.transaction('covers').objectStore('covers').get(id)
			request.onsuccess = () => resolve(request.result)
			request.onerror = () => reject(request.error)
		})
	} catch { return undefined }
}

export async function captureNotebookPreview(editor: Editor, id: string, isCurrent: () => boolean) {
	try {
		if (editor.isDisposed || !isCurrent()) return
		const pages = editor.getPages().map((page) => page.name)
		const shapes = editor.getCurrentPageShapesSorted().filter((shape) => {
			// Preview local ink and diagrams without loading media or embeds on the shelf.
			return !['image', 'video', 'embed', 'bookmark', 'group'].includes(shape.type)
		}).slice(-100)
		const bounds = shapes.flatMap((shape) => {
			const box = editor.getShapeMaskedPageBounds(shape)
			return box ? [box] : []
		})
		const picture = bounds.length ? await renderPicture(editor, shapes, bounds) : undefined
		const previous = picture ? undefined : await readNotebookPreview(id)
		const db = await getDatabase()
		if (!isCurrent()) return
		const transaction = db.transaction('covers', 'readwrite')
		transaction.objectStore('covers').put({ pages, picture: picture ?? previous?.picture } satisfies NotebookPreview, id)
		transaction.oncomplete = () => window.dispatchEvent(new CustomEvent(PREVIEW_EVENT, { detail: id }))
	} catch { /* Cached covers are optional. A failed export must never block notebook access. */ }
}

async function renderPicture(editor: Editor, shapes: TLShape[], bounds: Box[]) {
	const area = Box.Common(bounds)
	const scale = Math.min(1, 260 / Math.max(area.w, area.h, 1))
	if (scale < 0.00001) return undefined
	const result = await editor.toImage(shapes.map((shape) => shape.id), {
		format: 'jpeg', quality: 0.72, background: true, bounds: area, padding: 6, pixelRatio: 1, scale,
	})
	return result.blob.size <= 64 * 1024 ? result.blob : undefined
}
