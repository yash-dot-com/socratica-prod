import { useEffect, useRef, useState } from 'react'
import {
	defaultAddFontsFromNode,
	defaultBindingUtils,
	defaultEditorAssetUrls,
	defaultShapeUtils,
	Editor,
	StateNode,
	tipTapDefaultExtensions,
	TLBinding,
	TldrawEditor,
	TldrawUiContextProvider,
	TLShape,
} from 'tldraw'
import { customShapeUtils } from '../../shapes/MathShapeUtil'
import { canvasThemes, canvasUser } from '../../shapes/canvasTheme'

const viewerShapeUtils = [...defaultShapeUtils, ...customShapeUtils]

export function TldrawViewer({
	shapes,
	bindings,
}: {
	shapes: TLShape[]
	bindings: TLBinding[]
}) {
	const [editor, setEditor] = useState<Editor | null>(null)
	const [isVisible, setIsVisible] = useState(false)
	const containerRef = useRef<HTMLDivElement>(null)

	// Hide the component if it's outside of the current scroll area
	useEffect(() => {
		const observer = new IntersectionObserver(
			([entry]) => {
				setIsVisible(entry.isIntersecting)
			},
			{ rootMargin: '200px', threshold: 0 }
		)

		const currentElement = containerRef.current
		if (currentElement) observer.observe(currentElement)

		return () => {
			if (currentElement) observer.unobserve(currentElement)
		}
	}, [])

	useEffect(() => {
		if (!editor || editor.isDisposed || !isVisible) return
		const pageId = editor.getCurrentPageId()
		const ids = new Set(shapes.map(shape => shape.id))
		// The miniature has a separate page and never writes to the learner's board.
		editor.run(() => {
			editor.updateInstanceState({ isReadonly: true })
			const records = [
				...shapes.map(shape => ids.has(shape.parentId as TLShape['id']) ? shape : { ...shape, parentId: pageId }),
				...bindings.filter(binding => ids.has(binding.fromId) && ids.has(binding.toId)),
			]
			const next = new Set(records.map(record => record.id))
			const stale = editor.store.allRecords().flatMap(record =>
				(record.typeName === 'shape' || record.typeName === 'binding') && !next.has(record.id) ? [record.id] : [])
			editor.store.remove(stale)
			editor.store.put(records)
		}, { history: 'ignore' })
		const fit = () => {
			if (editor.isDisposed) return
			const bounds = editor.getCurrentPageBounds()
			if (bounds) editor.zoomToBounds(bounds, { inset: 32, immediate: true })
		}
		fit()
		const observer = new ResizeObserver(fit)
		observer.observe(editor.getContainer())
		return () => observer.disconnect()
	}, [shapes, bindings, editor, isVisible])

	if (!isVisible) {
		return <div ref={containerRef} className="tldraw-viewer" />
	}

	return (
		<div ref={containerRef} className="tldraw-viewer" inert aria-hidden="true">
			<TldrawUiContextProvider>
				<TldrawEditor
					licenseKey={import.meta.env.VITE_TLDRAW_LICENSE_KEY}
					themes={canvasThemes}
					user={canvasUser}
					autoFocus={false}
					onMount={setEditor}
					shapeUtils={viewerShapeUtils}
					bindingUtils={defaultBindingUtils}
					tools={tools}
					options={defaultOptions}
					assetUrls={defaultEditorAssetUrls}
					initialState="inspect"
				/>
			</TldrawUiContextProvider>
		</div>
	)
}

class InspectTool extends StateNode {
	static override id = 'inspect'
}

const tools = [InspectTool]

const defaultOptions = {
	text: {
		tipTapConfig: {
			extensions: tipTapDefaultExtensions,
		},
		addFontsFromNode: defaultAddFontsFromNode,
	},
}
