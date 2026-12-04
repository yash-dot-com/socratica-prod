import type { Editor } from 'tldraw'

export async function renderBoardPreview(editor: Editor): Promise<Blob | null> {
	const bounds = editor.getCurrentPageBounds()
	const ids = [...editor.getCurrentPageShapeIds()].filter(id => !editor.isShapeHidden(id))
	if (!bounds || !ids.length) return null
	const padded = bounds.clone().expandBy(Math.max(8, Math.max(bounds.w, bounds.h) * 0.045))
	const scale = Math.min(2, 640 / Math.max(1, padded.w), 420 / Math.max(1, padded.h))
	const { blob } = await editor.toImage(ids, {
		format: 'jpeg', quality: 0.84, darkMode: false, background: true,
		bounds: padded, padding: 0, scale, pixelRatio: 1,
	})
	return blob
}
