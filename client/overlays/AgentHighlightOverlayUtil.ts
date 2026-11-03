import {
	atom,
	Box,
	BoxModel,
	Editor,
	OverlayUtil,
	PI2,
	TLOverlay,
	TLPageId,
	TLShapeId,
	type TLShape,
	VecModel,
} from 'tldraw'
import { ContextItem } from '../../shared/types/ContextItem'
import { AgentAppAgentsManager } from '../agent/managers/AgentAppAgentsManager'

type AgentHighlightColor = 'selected' | 'tooltip'
const ANIMATION_PERIOD = 100_000
const DASH_SPEED = 20
const MINIMAP_FILL_ALPHA = 0.12
const MINIMAP_PULSE_PERIOD = 2400

interface AgentAreaHighlightOverlay extends TLOverlay {
	type: 'agent-highlight'
	props: {
		kind: 'area'
		bounds: BoxModel
		color: AgentHighlightColor
		generating: boolean
		label?: string
	}
}

interface AgentPointHighlightOverlay extends TLOverlay {
	type: 'agent-highlight'
	props: {
		kind: 'point'
		point: VecModel
		color: AgentHighlightColor
		generating: boolean
	}
}

type AgentHighlightOverlay = AgentAreaHighlightOverlay | AgentPointHighlightOverlay

export class AgentHighlightOverlayUtil extends OverlayUtil<AgentHighlightOverlay> {
	static override type = 'agent-highlight' as const
	override options = { zIndex: 700 }

	private readonly $animationElapsed = atom('agent highlight animation elapsed', 0)
	private hasAnimatedOverlays = false
	private readonly $referenceHighlight = atom<{
		bounds: BoxModel
		pageId: TLPageId
		label: string
	} | null>('board reference highlight', null)
	private referenceTimeout: ReturnType<typeof setTimeout> | undefined
	private labelObstacles: { shapes: TLShape[]; bounds: Box[] } | null = null

	/** Ephemeral navigation feedback; does not select or change board shapes. */
	highlightReference(bounds: BoxModel, pageId: TLPageId, label: string, durationMs: number | null = 1800) {
		clearTimeout(this.referenceTimeout)
		this.$referenceHighlight.set({ bounds, pageId, label })
		this.referenceTimeout = durationMs === null ? undefined
			: setTimeout(() => this.$referenceHighlight.set(null), durationMs)
	}

	clearReferenceHighlight() {
		clearTimeout(this.referenceTimeout)
		this.referenceTimeout = undefined
		this.$referenceHighlight.set(null)
	}

	constructor(editor: Editor) {
		super(editor)
		editor.on('tick', this.handleTick)
	}

	override dispose() {
		clearTimeout(this.referenceTimeout)
		this.editor.off('tick', this.handleTick)
		this.labelObstacles = null
	}

	override isActive(): boolean {
		return AgentAppAgentsManager.getAgents(this.editor).length > 0
	}

	override getOverlays(): AgentHighlightOverlay[] {
		const overlays: AgentHighlightOverlay[] = []
		const reference = this.$referenceHighlight.get()
		if (reference && reference.pageId === this.editor.getCurrentPageId()) {
			overlays.push({
				id: 'agent-highlight:board-reference',
				type: 'agent-highlight',
				props: {
					kind: 'area', bounds: reference.bounds, label: reference.label,
					color: 'selected', generating: false,
				},
			})
		}
		const agents = AgentAppAgentsManager.getAgents(this.editor)

		for (const agent of agents) {
			const activeRequest = agent.requests.getActiveRequest()
			const activeContextItems = activeRequest?.contextItems ?? []

			if (
				activeRequest?.bounds &&
				!this.isEquivalentToPendingContextArea(activeRequest.bounds, activeContextItems)
			) {
				overlays.push({
					id: `agent-highlight:${agent.id}:viewport`,
					type: 'agent-highlight',
					props: {
						kind: 'area',
						bounds: toBoxModel(activeRequest.bounds),
						color: 'tooltip',
						generating: true,
						label: `Agent ${agent.id.slice(0, 6)}'s view`,
					},
				})
			}

			const selectedContextItems = agent.requests.isGenerating() ? [] : agent.context.getItems()
			this.addContextItemOverlays(overlays, agent.id, 'selected', selectedContextItems, false)
			this.addContextItemOverlays(overlays, agent.id, 'active', activeContextItems, true)
		}

		return overlays
	}

	override render(ctx: CanvasRenderingContext2D, overlays: AgentHighlightOverlay[]): void {
		// Track whether any overlay is animating so the tick handler knows when to
		// advance the animation. This is a side effect, so it belongs in render
		// (an effect) rather than getOverlays (a reactive computation).
		this.hasAnimatedOverlays = overlays.some((overlay) => overlay.props.generating)

		const zoom = this.editor.getZoomLevel()
		const colors = this.getColors()
		const dashOffset = getDashOffset(this.$animationElapsed.get(), zoom)

		for (const overlay of overlays) {
			const color = colors[overlay.props.color]

			if (overlay.props.kind === 'area') {
				this.renderArea(ctx, overlay.props.bounds, {
					color,
					generating: overlay.props.generating,
					dashOffset,
					label: overlay.props.label,
					labelText: colors.labelText,
					zoom,
				})
			} else {
				this.renderPoint(ctx, overlay.props.point, {
					color,
					generating: overlay.props.generating,
					dashOffset,
					zoom,
				})
			}
		}
	}

	override renderMinimap(
		ctx: CanvasRenderingContext2D,
		overlays: AgentHighlightOverlay[],
		zoom: number
	): void {
		const colors = this.getColors()
		const animationElapsed = this.$animationElapsed.get()

		for (const overlay of overlays) {
			const color = colors[overlay.props.color]

			if (overlay.props.kind === 'area') {
				const bounds = Box.From(overlay.props.bounds).expandBy(4)
				const radius = Math.min(bounds.w, bounds.h, 3 / zoom)
				ctx.globalAlpha = overlay.props.generating
					? getMinimapPulseAlpha(animationElapsed)
					: MINIMAP_FILL_ALPHA
				ctx.fillStyle = color
				ctx.beginPath()
				ctx.roundRect(bounds.x, bounds.y, bounds.w, bounds.h, radius)
				ctx.fill()
				ctx.globalAlpha = 0.85
				ctx.lineWidth = 1 / zoom
				ctx.strokeStyle = color
				ctx.stroke()
				ctx.globalAlpha = 1
			} else {
				const radius = 3 / zoom
				ctx.beginPath()
				ctx.arc(overlay.props.point.x, overlay.props.point.y, radius, 0, PI2)
				ctx.fillStyle = color
				ctx.fill()
			}
		}
	}

	private addContextItemOverlays(
		overlays: AgentHighlightOverlay[],
		agentId: string,
		group: 'selected' | 'active',
		contextItems: ContextItem[],
		generating: boolean
	): void {
		const areaHighlights: AgentAreaHighlightOverlay[] = []
		const pointHighlights: AgentPointHighlightOverlay[] = []

		for (let i = 0; i < contextItems.length; i++) {
			const item = contextItems[i]
			const id = `agent-highlight:${agentId}:${group}:${i}`

			switch (item.type) {
				case 'area': {
					areaHighlights.push({
						id,
						type: 'agent-highlight',
						props: {
							kind: 'area',
							bounds: toBoxModel(item.bounds),
							color: 'selected',
							generating,
							label: generating && item.source === 'agent' ? 'Reviewing' : undefined,
						},
					})
					break
				}
				case 'shapes': {
					const bounds = this.editor.getShapesPageBounds(
						item.shapes.map((shape) => `shape:${shape.shapeId}` as TLShapeId)
					)
					if (!bounds) break
					areaHighlights.push({
						id,
						type: 'agent-highlight',
						props: {
							kind: 'area',
							bounds: toBoxModel(bounds),
							color: 'selected',
							generating,
						},
					})
					break
				}
				case 'shape': {
					const bounds = this.editor.getShapePageBounds(`shape:${item.shape.shapeId}` as TLShapeId)
					if (!bounds) break
					areaHighlights.push({
						id,
						type: 'agent-highlight',
						props: {
							kind: 'area',
							bounds: toBoxModel(bounds),
							color: 'selected',
							generating,
						},
					})
					break
				}
				case 'point': {
					pointHighlights.push({
						id,
						type: 'agent-highlight',
						props: {
							kind: 'point',
							point: item.point,
							color: 'selected',
							generating,
						},
					})
					break
				}
			}
		}

		overlays.push(...areaHighlights, ...pointHighlights)
	}

	private isEquivalentToPendingContextArea(
		agentViewportBounds: BoxModel,
		contextItems: ContextItem[]
	): boolean {
		return contextItems.some(
			(item) =>
				item.type === 'area' &&
				item.source === 'agent' &&
				Box.Equals(item.bounds, agentViewportBounds)
		)
	}

	private renderArea(
		ctx: CanvasRenderingContext2D,
		pageBounds: BoxModel,
		{
			color,
			generating,
			dashOffset,
			label,
			labelText,
			zoom,
		}: {
			color: string
			generating: boolean
			dashOffset: number
			label?: string
			labelText: string
			zoom: number
		}
	): void {
		const bounds = Box.From(pageBounds).expandBy(8 / zoom)
		ctx.save()
		ctx.strokeStyle = color
		ctx.lineWidth = (generating ? 1 : 1.5) / zoom
		ctx.lineCap = 'round'
		if (generating) {
			ctx.setLineDash([4 / zoom, 4 / zoom])
			ctx.lineDashOffset = dashOffset
		}
		ctx.beginPath()
		ctx.roundRect(bounds.x, bounds.y, bounds.w, bounds.h, Math.min(6 / zoom, bounds.w / 2, bounds.h / 2))
		ctx.stroke()
		ctx.restore()

		if (label) {
			this.renderLabel(ctx, bounds, label, color, labelText, zoom)
		}
	}

	private renderPoint(
		ctx: CanvasRenderingContext2D,
		pagePoint: VecModel,
		{
			color,
			generating,
			dashOffset,
			zoom,
		}: { color: string; generating: boolean; dashOffset: number; zoom: number }
	): void {
		const radius = 3 / zoom
		ctx.save()
		ctx.beginPath()
		ctx.arc(pagePoint.x, pagePoint.y, radius, 0, PI2)
		ctx.strokeStyle = color
		ctx.fillStyle = color
		ctx.lineCap = 'round'
		ctx.lineJoin = 'round'
		if (generating) {
			ctx.setLineDash([3 / zoom, 3 / zoom])
			ctx.lineDashOffset = dashOffset
			ctx.lineWidth = 2 / zoom
			ctx.stroke()
		} else {
			ctx.lineWidth = 1 / zoom
			ctx.fill()
			ctx.stroke()
		}
		ctx.restore()
	}

	private renderLabel(
		ctx: CanvasRenderingContext2D,
		bounds: Box,
		label: string,
		color: string,
		labelText: string,
		zoom: number
	): void {
		const scale = 1 / zoom
		const height = 28
		const gap = 12 * scale
		const fontFamily = this.editor.getCurrentTheme().fonts.sans.fontFamily
		const background = this.editor.getCurrentTheme().colors[this.editor.getColorMode()].background
		const viewport = this.editor.getViewportPageBounds().clone().expandBy(-12 * scale)

		ctx.save()
		ctx.font = `500 12px ${fontFamily}`
		const maxWidth = Math.max(40, Math.min(320, viewport.w * zoom))
		let text = label
		if (ctx.measureText(text).width + 32 > maxWidth) {
			while (text.length > 0 && ctx.measureText(text + '…').width + 32 > maxWidth) {
				text = text.slice(0, -1)
			}
			text += '…'
		}
		const width = Math.min(maxWidth, Math.ceil(ctx.measureText(text).width) + 32)
		const w = width * scale
		const h = height * scale
		const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)
		const candidates = [
			new Box(bounds.x, bounds.y - gap - h, w, h),
			new Box(bounds.x + bounds.w + gap, bounds.y + (bounds.h - h) / 2, w, h),
			new Box(bounds.x, bounds.y + bounds.h + gap, w, h),
			new Box(bounds.x - gap - w, bounds.y + (bounds.h - h) / 2, w, h),
		].map((candidate) => new Box(
			clamp(candidate.x, viewport.x, viewport.x + viewport.w - w),
			clamp(candidate.y, viewport.y, viewport.y + viewport.h - h), w, h
		))
		const shapes = this.editor.getCurrentPageShapesSorted()
		// Bounds change with document records, not with every animation tick or camera pan.
		if (this.labelObstacles?.shapes !== shapes) {
			this.labelObstacles = { shapes, bounds: shapes
				.map((shape) => this.editor.getShapeMaskedPageBounds(shape))
				.filter((shapeBounds): shapeBounds is Box => !!shapeBounds) }
		}
		const obstacles = this.labelObstacles.bounds
		const position = candidates.find((candidate) =>
			viewport.includes(candidate) && !candidate.collides(bounds) &&
			!obstacles.some((obstacle) => candidate.clone().expandBy(4 * scale).collides(obstacle))
		)
		// The lesson panel still names the step when the board has no clear space for a badge.
		if (!position) { ctx.restore(); return }

		// A short connector links the detached label to its target without crossing its contents.
		let fromX: number, fromY: number, toX: number, toY: number
		if (position.y + h <= bounds.y) {
			fromX = clamp(position.x + w / 2, bounds.x, bounds.x + bounds.w)
			fromY = bounds.y
			toX = clamp(fromX, position.x + 8 * scale, position.x + w - 8 * scale)
			toY = position.y + h
		} else if (position.y >= bounds.y + bounds.h) {
			fromX = clamp(position.x + w / 2, bounds.x, bounds.x + bounds.w)
			fromY = bounds.y + bounds.h
			toX = clamp(fromX, position.x + 8 * scale, position.x + w - 8 * scale)
			toY = position.y
		} else {
			const right = position.x >= bounds.x + bounds.w
			fromX = right ? bounds.x + bounds.w : bounds.x
			fromY = clamp(position.y + h / 2, bounds.y, bounds.y + bounds.h)
			toX = right ? position.x : position.x + w
			toY = position.y + h / 2
		}
		ctx.strokeStyle = color
		ctx.lineWidth = scale
		ctx.beginPath()
		ctx.moveTo(fromX, fromY)
		ctx.lineTo(toX, toY)
		ctx.stroke()

		ctx.translate(position.x, position.y)
		ctx.scale(scale, scale)
		ctx.fillStyle = background
		ctx.shadowColor = 'rgba(24, 48, 88, 0.14)'
		ctx.shadowBlur = 10
		ctx.shadowOffsetY = 3
		ctx.beginPath()
		ctx.roundRect(0, 0, width, height, 8)
		ctx.fill()
		ctx.shadowColor = 'transparent'
		ctx.strokeStyle = color
		ctx.lineWidth = 1
		ctx.stroke()
		ctx.fillStyle = color
		ctx.beginPath()
		ctx.arc(11, height / 2, 3, 0, PI2)
		ctx.fill()
		ctx.fillStyle = labelText
		ctx.textBaseline = 'middle'
		ctx.fillText(text, 21, height / 2)
		ctx.restore()
	}

	private getColors() {
		const themeColors = this.editor.getCurrentTheme().colors[this.editor.getColorMode()]
		return {
			selected: themeColors.selectionStroke,
			tooltip: themeColors.text,
			labelText: themeColors.text,
		}
	}

	private handleTick = (elapsed: number) => {
		if (!this.hasAnimatedOverlays) return
		this.$animationElapsed.update((phase) => (phase + elapsed) % ANIMATION_PERIOD)
	}
}

function toBoxModel(box: BoxModel): BoxModel {
	return { x: box.x, y: box.y, w: box.w, h: box.h }
}

function getMinimapPulseAlpha(phase: number): number {
	const progress = (phase % MINIMAP_PULSE_PERIOD) / MINIMAP_PULSE_PERIOD
	return MINIMAP_FILL_ALPHA + 0.06 * (0.5 + Math.sin(progress * PI2 - Math.PI / 2) * 0.5)
}

function getDashOffset(elapsed: number, zoom: number): number {
	return -((elapsed / 1000) * DASH_SPEED) / zoom
}
