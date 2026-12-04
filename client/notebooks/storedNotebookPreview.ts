import {
	createTLStore, defaultAddFontsFromNode, defaultBindingUtils, defaultEditorAssetUrls, defaultShapeUtils, Editor,
	loadSnapshot, tipTapDefaultExtensions, type TLEditorSnapshot, type TLRecord,
} from 'tldraw'
import { desktopAssetUrls } from '../desktopAssets'
import { customShapeUtils } from '../shapes/MathShapeUtil'
import { styledBoardShapes } from '../shapes/boardTextSizing'
import { canvasThemes } from '../shapes/canvasTheme'
import { LineEndpointBindingUtil } from '../shapes/lineConnections'
import { boardKey } from './library'
import { renderBoardPreview } from './boardPreviewImage'

function result<T>(request: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result)
		request.onerror = () => reject(request.error)
	})
}

// Older tldraw boards are in a separate versioned IndexedDB for each persistence key.
// Never create, migrate or write to that database while generating its first preview.
async function existingDatabase(name: string) {
	const open = indexedDB.open(name)
	open.onupgradeneeded = () => open.transaction?.abort()
	return result(open)
}

// Render only an in-memory snapshot. An old board never acquires a write-capable sync client.
export async function renderStoredNotebook(id: string, signal: AbortSignal): Promise<Blob | null> {
	signal.throwIfAborted()
	const db = await existingDatabase('TLDRAW_DOCUMENT_v2' + boardKey(id))
	const container = document.createElement('div')
	const assetUrls = new Map<string, string>()
	let editor: Editor | undefined
	let store: ReturnType<typeof createTLStore> | undefined
	try {
		const recordsStore = db.transaction('records').objectStore('records')
		const records: TLRecord[] = await result(recordsStore.getAll())
		if (!records.some(record => record.typeName === 'shape')) return null
		signal.throwIfAborted()
		const overrides = [...customShapeUtils, ...styledBoardShapes]
		const shapeUtils = [...defaultShapeUtils.filter(s => !overrides.some(o => o.type === s.type)), ...overrides]
		const bindingUtils = [...defaultBindingUtils, LineEndpointBindingUtil]
		store = createTLStore({ shapeUtils, bindingUtils, themes: canvasThemes, assets: {
			async upload() { throw new Error('Preview is read-only.') },
			async resolve(asset) {
				const src = asset.props.src
				if (!src?.startsWith('asset:')) return src || null
				const existing = assetUrls.get(asset.id)
				if (existing) return existing
				const file: Blob | undefined = db.objectStoreNames.contains('assets')
					? await result(db.transaction('assets').objectStore('assets').get(asset.id)) : undefined
				if (!file || signal.aborted) return null
				const url = URL.createObjectURL(file)
				assetUrls.set(asset.id, url)
				return url
			},
		} })
		const savedSchema = db.objectStoreNames.contains('schema')
			? await result(db.transaction('schema').objectStore('schema').get('schema')) : undefined
		const latest = store.schema.serialize()
		const schema = savedSchema ?? { schemaVersion: 2, sequences: Object.fromEntries(
			Object.keys(latest.schemaVersion === 2 ? latest.sequences : {}).map(key => [key, 0]),
		) }
		loadSnapshot(store, { schema, store: Object.fromEntries(records.map(record => [record.id, record])) })
		container.className = 'tl-container tl-theme__light'
		container.setAttribute('aria-hidden', 'true')
		container.inert = true
		container.style.cssText = 'position:fixed;left:-10000px;top:0;width:640px;height:420px;pointer-events:none'
		document.body.appendChild(container)
		editor = new Editor({
			store, shapeUtils, bindingUtils, tools: [], getContainer: () => container,
			colorScheme: 'light', themes: canvasThemes, licenseKey: import.meta.env.VITE_TLDRAW_LICENSE_KEY,
			fontAssetUrls: desktopAssetUrls?.fonts ?? defaultEditorAssetUrls.fonts,
			getShapeVisibility: shape => shape.meta.annotationPoint === true ? 'hidden' : 'inherit',
			options: { text: { tipTapConfig: { extensions: tipTapDefaultExtensions }, addFontsFromNode: defaultAddFontsFromNode } },
		})
		type SessionRow = { updatedAt: number; snapshot: TLEditorSnapshot['session'] }
		const sessions: SessionRow[] = db.objectStoreNames.contains('session_state')
			? await result(db.transaction('session_state').objectStore('session_state').getAll()) : []
		const page = sessions.sort((a, b) => b.updatedAt - a.updatedAt)[0]?.snapshot.currentPageId
		if (page && editor.getPages().some(item => item.id === page)) editor.setCurrentPage(page)
		signal.throwIfAborted()
		return await renderBoardPreview(editor)
	} finally {
		editor?.dispose()
		store?.dispose()
		container.remove()
		for (const url of assetUrls.values()) URL.revokeObjectURL(url)
		db.close()
	}
}
