import { PageRecordType, type Editor, type TLContent } from 'tldraw'

const transferKey = 'socratica:landing-board:'

export function receiveLandingBoard(editor: Editor) {
	const params = new URLSearchParams(location.hash.slice(1))
	const id = params.get('board')
	if (!id || !new URLSearchParams(location.search).has('workspace')) return
	const key = transferKey + id
	const saved = sessionStorage.getItem(key)
	if (saved === null) return
	const content: TLContent | null = JSON.parse(saved)
	const page = PageRecordType.createId()
	editor.run(() => {
		if (editor.getPages().length < editor.options.maxPages) {
			editor.createPage({ id: page, name: 'Volume of a sphere' })
			editor.setCurrentPage(page)
			if (content) editor.putContentOntoCurrentPage(content, { preservePosition: true })
			editor.zoomToFit()
		} else if (content) {
			// At the page limit, place the lesson beside existing content.
			const bounds = editor.getCurrentPageBounds()
			editor.putContentOntoCurrentPage(content, { preservePosition: true, select: true })
			const lesson = editor.getSelectionPageBounds()
			if (bounds && lesson) editor.nudgeShapes(editor.getSelectedShapeIds(), { x: bounds.maxX + 80 - lesson.minX, y: bounds.minY - lesson.minY })
			editor.zoomToSelection()
		}
	})
	sessionStorage.removeItem(key)
	params.delete('board')
	history.replaceState(history.state, '', location.pathname + location.search + (params.size ? '#' + params : ''))
}
