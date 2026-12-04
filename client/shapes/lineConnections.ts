import {
	BindingUtil, Geometry2dFilters, LineShapeUtil, T, Vec, sortByIndex, vecModelValidator,
	type BindingOnCreateOptions, type BindingOnShapeChangeOptions, type Editor, type TLBinding,
	type TLHandleDragInfo, type TLLineShape, type TLShape, type TLShapeId, type VecModel,
} from 'tldraw'

const bindingType = 'line-endpoint'
declare module '@tldraw/tlschema' {
	export interface TLGlobalBindingPropsMap {
		'line-endpoint': { pointId: string; anchor: VecModel }
	}
}
type EndpointBinding = TLBinding<typeof bindingType>

export class LineEndpointBindingUtil extends BindingUtil<EndpointBinding> {
	static override type = bindingType
	static override props = { pointId: T.string, anchor: vecModelValidator }
	override getDefaultProps() { return {} }

	override onAfterCreate({ binding }: BindingOnCreateOptions<EndpointBinding>) { this.follow(binding) }
	override onAfterChangeToShape({ binding }: BindingOnShapeChangeOptions<EndpointBinding>) { this.follow(binding) }
	override onAfterChangeFromShape({ binding, shapeBefore, shapeAfter }: BindingOnShapeChangeOptions<EndpointBinding>) {
		if (shapeBefore.type === 'line' && shapeAfter.type === 'line' &&
			Object.keys(shapeBefore.props.points).length !== Object.keys(shapeAfter.props.points).length) {
			const vertices = Object.values(shapeAfter.props.points).sort(sortByIndex)
			const key = binding.props.pointId
			if (vertices[0]?.id !== key && vertices[vertices.length - 1]?.id !== key) {
				this.editor.deleteBinding(binding.id)
				return
			}
		}
		this.follow(binding)
	}

	private follow(binding: EndpointBinding) {
		const { editor } = this
		const line = editor.getShape(binding.fromId)
		const target = editor.getShape(binding.toId)
		if (line?.type !== 'line' || !target) return
		const { pointId, anchor } = binding.props
		const point = line.props.points[pointId]
		if (!point || editor.getAncestorPageId(line) !== editor.getAncestorPageId(target)) {
			editor.deleteBinding(binding.id)
			return
		}
		const bounds = editor.getShapeGeometry(target).bounds
		const page = editor.getShapePageTransform(target).applyToPoint({ x: bounds.x + anchor.x * bounds.w, y: bounds.y + anchor.y * bounds.h })
		const local = editor.getPointInShapeSpace(line, page)
		if (Vec.Dist2(local, point) < 0.000001) return
		editor.run(() => editor.updateShape<TLLineShape>({
			id: line.id, type: 'line',
			props: { points: { ...line.props.points, [pointId]: { ...point, x: local.x, y: local.y } } },
		}), { ignoreShapeLock: true })
	}
}

function isConnectable(shape: TLShape) {
	if (shape.meta.annotation || shape.meta.annotationPoint) return false
	if (shape.type === 'draw') return shape.props.isClosed
	return ['geo', 'note', 'text', 'image', 'math', 'interactive', 'bookmark', 'video'].includes(shape.type)
}

// Automatic repair only picks endpoints touching an outline. A deliberately placed
// endpoint can also pin to an interior point, such as the center of a circle.
type EndpointOptions = { pointId?: string; interactive?: boolean; start?: TLShapeId; end?: TLShapeId }
export function attachLineEnds(editor: Editor, line: TLLineShape, options: EndpointOptions = {}) {
	const points = Object.values(line.props.points).sort(sortByIndex)
	if (points.length < 2 || line.meta.annotation || line.meta.annotationPoint) return
	const bound = editor.getBindingsFromShape(line, bindingType)
	const transform = editor.getShapePageTransform(line)
	const margin = options.interactive ? 7 / editor.getZoomLevel() : 3
	for (const point of [points[0], points[points.length - 1]]) {
		if ((options.pointId && options.pointId !== point.id) || bound.some(b => b.props.pointId === point.id)) continue
		const page = transform.applyToPoint(point)
		const filters = Geometry2dFilters.EXCLUDE_NON_STANDARD
		const targetId = point === points[0] ? options.start : options.end
		const target = targetId ? editor.getShape(targetId) : editor.getShapeAtPoint(page, {
			margin, hitInside: true, hitLocked: true,
			filter(shape) {
				if (!isConnectable(shape)) return false
				if (options.interactive) return true
				const nearest = editor.getShapeGeometry(shape).nearestPoint(editor.getPointInShapeSpace(shape, page), filters)
				return Vec.Dist2(editor.getShapePageTransform(shape).applyToPoint(nearest), page) <= margin * margin
			},
		})
		if (!target || !isConnectable(target) || !editor.isShapeInPage(target)) continue
		const geometry = editor.getShapeGeometry(target)
		const bounds = geometry.bounds
		if (!bounds.w || !bounds.h) continue
		const local = editor.getPointInShapeSpace(target, page)
		const edge = geometry.nearestPoint(local, filters)
		const inside = geometry.hitTestPoint(local, 0, true, filters)
		const anchor = (options.interactive || targetId) && inside && Vec.Dist2(local, edge) > margin * margin ? local : edge
		editor.createBinding({
			type: bindingType, fromId: line.id, toId: target.id,
			props: { pointId: point.id, anchor: { x: (anchor.x - bounds.x) / bounds.w, y: (anchor.y - bounds.y) / bounds.h } },
		})
	}
}

export class ConnectedLineShapeUtil extends LineShapeUtil {
	override onHandleDragStart(shape: TLLineShape, info: TLHandleDragInfo<TLLineShape>) {
		for (const binding of this.editor.getBindingsFromShape(shape, bindingType)) {
			if (binding.props.pointId === info.handle.id) this.editor.deleteBinding(binding.id)
		}
		return super.onHandleDragStart(shape, info)
	}

	override onHandleDragEnd(shape: TLLineShape, info: TLHandleDragInfo<TLLineShape>) {
		attachLineEnds(this.editor, shape, { interactive: true, pointId: info.isCreatingShape ? undefined : info.handle.id })
	}

	override onTranslateStart(shape: TLLineShape) {
		const moving = this.editor.getShapeAndDescendantIds(this.editor.getSelectedShapeIds())
		for (const binding of this.editor.getBindingsFromShape(shape, bindingType)) {
			if (!moving.has(binding.toId)) this.editor.deleteBinding(binding.id)
		}
	}

	override onTranslateEnd(_initial: TLLineShape, current: TLLineShape) {
		attachLineEnds(this.editor, current)
	}
}

export function restoreLineConnections(editor: Editor) {
	const restorePage = () => editor.run(() => {
		for (const shape of editor.getCurrentPageShapes()) {
			if (shape.type === 'line') attachLineEnds(editor, shape)
		}
	}, { history: 'ignore' })
	restorePage()
	return editor.sideEffects.registerAfterChangeHandler('instance', (before, after) => {
		if (before.currentPageId !== after.currentPageId) restorePage()
	})
}
