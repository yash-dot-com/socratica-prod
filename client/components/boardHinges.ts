import { useLayoutEffect } from 'react'
import { react, type Editor, type TLShape, type TLShapeId } from 'tldraw'

type Hinge = { base: number; transform: string }
type Bounds = { minX: number; minY: number; maxX: number; maxY: number; w: number; h: number }
type Part = { shape: TLShape; box: Bounds; text: boolean; family: string; step: string; diagram: string; note: string }

function partsOfPage(editor: Editor) {
	const parts: Part[] = []
	for (const id of editor.getCurrentPageShapeIds()) {
		const shape = editor.getShape(id)
		if (!shape || shape.type === 'group' || editor.isShapeHidden(shape)) continue
		const box = editor.getShapePageBounds(shape)
		if (!box) continue
		const meta = shape.meta
		// Descriptive generated IDs such as "piston-stroke-rod" and "piston-stroke-head"
		// can corroborate proximity, but cannot on their own join distant illustrations.
		const stem = id.slice(6).toLowerCase().split(/[-_:]/).slice(0,-1)
		const family = stem.some(word => /^[a-z]{3,}$/.test(word) && !['shape','draw','line','text','geo','label'].includes(word)) ? stem.join('-') : ''
		const step = meta.lessonStep ?? meta.stepId ?? meta.batchId ?? meta.batchName
		parts.push({ shape, box, family, step: step == null ? '' : String(meta.lessonId ?? '') + ':' + String(step),
			diagram: String(meta.diagramId ?? meta.illustrationId ?? ''), note: typeof meta.note === 'string' ? meta.note : '',
			text: shape.type === 'text' || shape.type === 'math' })
	}
	return parts
}

function gap(a: Bounds, b: Bounds) {
	return Math.hypot(Math.max(0,a.minX-b.maxX,b.minX-a.maxX), Math.max(0,a.minY-b.maxY,b.minY-a.maxY))
}

function related(a: Part, b: Part) {
	return !!(a.diagram && a.diagram === b.diagram || a.step && a.step === b.step ||
		a.family && a.family === b.family || a.note.length > 8 && a.note === b.note)
}

function illustrationHinges(editor: Editor) {
	const parts = partsOfPage(editor)
	const parents = new Map(parts.map(p => [p.shape.id,p.shape.id]))
	const root = (id: TLShapeId): TLShapeId => {
		let parent = parents.get(id) ?? id
		while (parent !== (parents.get(parent) ?? parent)) {
			const next = parents.get(parent)!
			parents.set(parent, parents.get(next) ?? next)
			parent = next
		}
		parents.set(id, parent)
		return parent
	}
	const join = (a: TLShapeId, b: TLShapeId) => {
		if (parents.has(a) && parents.has(b)) parents.set(root(a),root(b))
	}
	const owners = new Map<string,TLShapeId>()
	for (const { shape, diagram } of parts) {
		const container = editor.getShapeAncestors(shape).find(s => s.type === 'group' || s.type === 'frame')
		const equation = typeof shape.meta.equationId === 'string'
			? 'equation:' + JSON.stringify([shape.meta.lessonId, shape.meta.equationId]) : undefined
		for (const owner of [container?.id, equation, shape.type === 'frame' ? shape.id : undefined, diagram && 'diagram:' + diagram]) {
			if (!owner) continue
			const first = owners.get(owner)
			if (first) join(first,shape.id)
			else owners.set(owner,shape.id)
		}
		if (shape.type === 'line' || shape.type === 'arrow') {
			const bindings = editor.getBindingsFromShape(shape, shape.type === 'line' ? 'line-endpoint' : 'arrow')
			for (const binding of bindings) join(shape.id,binding.toId)
		}
	}

	const ink = parts.filter(p => !p.text).sort((a,b) => a.box.minX-b.box.minX)
	// Older boards often contain several independent strokes per object. Compare in page units
	// so camera motion or culling can never change membership.
	for (let i=0; i<ink.length; i++) {
		const a = ink[i]
		for (let j=i+1; j<ink.length; j++) {
			const b = ink[j]
			if (b.box.minX - a.box.maxX > 144) break
			if (a.diagram && b.diagram && a.diagram !== b.diagram) continue
			const size = Math.min(Math.max(a.box.w,a.box.h),Math.max(b.box.w,b.box.h))
			const near = related(a,b) ? Math.min(144,Math.max(32,size*.6)) : Math.min(42, Math.max(12,size*.16))
			if (gap(a.box,b.box)<=near) join(a.shape.id,b.shape.id)
		}
	}
	const boardBases = new Map<TLShapeId,number>()
	for (const {shape,box} of ink) {
		const key = root(shape.id)
		boardBases.set(key,Math.max(box.maxY,boardBases.get(key) ?? -Infinity))
	}
	// Titles, paragraphs and equations also stand upright when they have no illustration.
	const textBases = new Map<TLShapeId,number>()
	for (const part of parts) {
		if (!part.text) continue
		const key = root(part.shape.id)
		textBases.set(key, Math.max(part.box.maxY, textBases.get(key) ?? -Infinity))
	}
	const hinges = new Map<string,Hinge>()
	for (const part of parts) {
		const key = root(part.shape.id)
		let base = boardBases.get(key)
		if (base === undefined && part.text && !part.shape.meta.equationId) {
			const caption = editor.getShapeUtil(part.shape).getText?.(part.shape) ?? ''
			if (caption.trim().length <= 68 && caption.trim().split(/\n/).length <= 2) {
				// Attach a label to at most one illustration. Labels never bridge two pictures.
				let nearest: Part | undefined
				let score = Infinity
				for (const candidate of ink) {
					if (part.diagram && candidate.diagram && part.diagram !== candidate.diagram) continue
					const distance = gap(part.box,candidate.box)
					// Keep an illustration's heading above it as both turn upright.
					const above = part.box.maxY <= candidate.box.minY &&
						part.box.minX < candidate.box.maxX && part.box.maxX > candidate.box.minX
					const headingGap = above ? Math.min(96, part.box.h * 2) : 0
					const labelGap = related(part,candidate) ? 52 : Math.min(20,Math.max(6,part.box.h*.40))
					const limit = Math.max(headingGap, labelGap)
					if (distance > limit) continue
					const centerDistance = Math.hypot((part.box.minX+part.box.maxX-candidate.box.minX-candidate.box.maxX)/2,
						(part.box.minY+part.box.maxY-candidate.box.minY-candidate.box.maxY)/2)
					const rank = distance + Math.min(1,centerDistance*.001)
					if (rank < score) { nearest=candidate; score=rank }
				}
				if (nearest) base = boardBases.get(root(nearest.shape.id))
			}
		}
		hinges.set(part.shape.id, { base: base ?? textBases.get(key) ?? part.box.maxY, transform: editor.getShapePageTransform(part.shape).toCssString() })
	}
	return hinges
}

const shapeNodes = '.tl-shape[data-shape-id],.depth-model-shape[data-model-shape]'

export function useBoardHinges(editor: Editor, canvas: HTMLElement | null, enabled: boolean) {
	useLayoutEffect(() => {
		const layer = canvas?.querySelector<HTMLElement>('.tl-shapes')
		if (!enabled || !layer) return
		let hinges = new Map<string, Hinge>()
		const apply = (node: HTMLElement) => {
			const id = node.dataset.shapeId ?? node.dataset.modelShape
			const hinge = id && hinges.get(id)
			if (!hinge) { delete node.dataset.boardHinge; return }
			node.dataset.boardHinge = ''
			node.style.setProperty('--native-shape', hinge.transform)
			node.style.setProperty('--hinge-base', String(hinge.base))
		}
		const dispose = react('upright drawing anchors', () => {
			hinges = illustrationHinges(editor)
			layer.querySelectorAll<HTMLElement>(shapeNodes).forEach(apply)
		})
		const observer = new MutationObserver(entries => {
			for (const entry of entries) {
				for (const n of entry.addedNodes) {
					if (!(n instanceof HTMLElement)) continue
					if (n.matches(shapeNodes)) apply(n)
					else if (n.classList.contains('board-depth-models')) n.querySelectorAll<HTMLElement>(shapeNodes).forEach(apply)
				}
			}
		})
		observer.observe(layer, { childList: true, subtree: true })
		return () => { dispose(); observer.disconnect() }
	}, [canvas, editor, enabled])
}
