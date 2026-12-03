import {
	Box, createShapeId, DefaultColorStyle, toRichText, useDialogs, useEditor, useReadonly, useValue,
	TldrawUiDialogBody, TldrawUiDialogCloseButton, TldrawUiDialogHeader, TldrawUiDialogTitle,
	TldrawUiMenuItem, type Editor, type TLShapePartial,
} from 'tldraw'

function label(x: number, y: number, text: string, scale: number, serif = false): TLShapePartial {
	return { id: createShapeId(), type: 'text', x, y, props: { richText: toRichText(text), font: serif ? 'serif' : 'sans', size: 'm', scale, color: 'black', textAlign: 'start' } }
}

const layers = Array.from({ length: 15 }, (_, i) => {
	const h = (7 - i) / 7.45
	const width = 276 * Math.sqrt(1 - h * h)
	return { h, width, id: createShapeId('sphere-layer-' + i) }
})

function layerPositions(spacing: number) {
	return layers.map(({ h, width, id }) => ({ id, type: 'geo' as const, x: -width / 2, y: -h * (128 + spacing) - width * .095 }))
}

export function installSphereLesson(editor: Editor) {
	if (editor.getDocumentSettings().meta.sphereLessonInstalled) return
	const positions = layerPositions(20)
	editor.run(() => {
		editor.createShapes(layers.map<TLShapePartial>(({ width }, i) => ({
			...positions[i], meta: { tutorInk: true },
			props: { geo: 'ellipse', w: width, h: width * .19, color: i === 7 ? 'orange' : 'grey', dash: 'solid', size: 's', fill: i === 7 ? 'lined-fill' : 'semi' },
		})).reverse())
		editor.groupShapes(layers.map(layer => layer.id))
		editor.selectNone()
		editor.createShapes([label(-154, -249, 'Volume of a sphere', 1.35, true), label(-145, 213, 'V = 4⁄3 πr³', 1.2, true),
			label(-145, 253, 'Add the volumes of the thin disks.', .72)])
		editor.updatePage({ id: editor.getCurrentPageId(), name: 'Volume of a sphere', meta: { sliceSpacing: 20 } })
		editor.updateDocumentSettings({ meta: { ...editor.getDocumentSettings().meta, sphereLessonInstalled: true } })
		editor.zoomToBounds(new Box(-185, -270, 370, 570), { inset: 64 })
		editor.setStyleForNextShapes(DefaultColorStyle, 'blue')
	}, { history: 'ignore' })
}

export function fitSpherePreview(editor: Editor) {
	if (!editor.getCurrentPageShapeIds().has(layers[7].id)) {
		const page = editor.getCurrentPageBounds()
		if (page) editor.zoomToBounds(page, { inset: 64 })
		return
	}
	const bounds = editor.getShapePageBounds(layers[7].id)
	if (!bounds) return
	// Frame the lesson around its equator even when the saved workspace camera is far away.
	const lesson = new Box(bounds.midX - 185, bounds.midY - 270, 370, 570)
	editor.zoomToBounds(lesson, { inset: 64 })
}

function useSphereSpacing(editor: Editor) {
	return useValue('sphere slice spacing', () => {
		const page = editor.getCurrentPage()
		return typeof page.meta.sliceSpacing === 'number' && editor.getCurrentPageShapeIds().has(layers[7].id)
			? page.meta.sliceSpacing : null
	}, [editor])
}

export function SphereSpacingMenuItem() {
	const editor = useEditor()
	const { addDialog } = useDialogs()
	const spacing = useSphereSpacing(editor)
	const readonly = useReadonly()
	if (readonly || spacing === null) return null
	return <TldrawUiMenuItem id="sphere-spacing" label="Adjust sphere slices" onSelect={() => {
		addDialog({ id: 'sphere-spacing', component: SphereSpacingDialog })
	}}/>
}

function SphereSpacingDialog() {
	const editor = useEditor()
	const spacing = useSphereSpacing(editor)
	if (spacing === null) return null
	return <>
		<TldrawUiDialogHeader><TldrawUiDialogTitle>Adjust sphere slices</TldrawUiDialogTitle><TldrawUiDialogCloseButton/></TldrawUiDialogHeader>
		<TldrawUiDialogBody><label className="sphere-spacing">Distance between slices
		<input type="range" min="0" max="65" value={spacing} onChange={event => {
			const next = Number(event.target.value)
			const page = editor.getCurrentPage()
			editor.run(() => {
				editor.updateShapes(layers.flatMap(({ id, h }) => {
					const shape = editor.getShape(id)
					return shape ? [{ id, type: shape.type, y: shape.y - h * (next - spacing) }] : []
				}))
				editor.updatePage({ id: page.id, meta: { ...page.meta, sliceSpacing: next } })
			})
		}}/>
		</label></TldrawUiDialogBody>
	</>
}

/** Advance the editable figure in step with the landing example's narration. */
export function prepareSphereDrawing(editor: Editor, animated: boolean) {
	const x = 355, y = -80
	const line = (left: number, top: number, width: number, height: number): TLShapePartial => ({
		id: createShapeId(), type: 'geo', x: left, y: top,
		props: { geo: 'rectangle', w: width, h: height, color: 'blue', dash: 'solid', size: 's', fill: 'solid' },
	})
	const steps: Array<[number, TLShapePartial]> = [
		[0, label(x - 6, y - 74, 'One slice of the sphere', 1, true)],
		[.08, {id:createShapeId(), type:'geo', x, y, props:{geo:'ellipse',w:200,h:200,color:'blue',dash:'solid',size:'s',fill:'none'}}],
		[.21, line(x + 20, y + 40, 160, 1)],
		[.32, line(x + 100, y + 40, 1, 60)],
		[.37, label(x + 107, y + 58, 'h', .68, true)],
		[.43, label(x + 120, y + 11, 'slice', .6)],
		[.58, label(x - 8, y + 222, 'Slice area = π(r² − h²)', .86, true)],
		[.85, label(x - 8, y + 264, 'Add the disks: V = ⁴⁄₃ πr³', .8, true)],
	]
	let cursor = 0
	return (progress: number) => {
		if (!cursor) editor.zoomToBounds(new Box(x - 42, y - 105, 355, 445), {inset: 48, animation: animated ? {duration: 460} : undefined})
		const next: TLShapePartial[] = []
		while (cursor < steps.length && steps[cursor][0] <= progress) {
			next.push({...steps[cursor][1], id:createShapeId('sphere-demo-' + cursor)})
			cursor++
		}
		if (next.length) editor.createShapes(next)
	}
}

