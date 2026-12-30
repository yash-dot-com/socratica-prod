import { atom, type Box, type RecordsDiff, type TLEventInfo, type TLRecord, type TLShapeId } from 'tldraw'
import { BaseAgentManager } from './BaseAgentManager'

// Follow the current answer, independent of the bounds sent to the tutor.
// The latter can still describe the previous diagram during a long turn.
export class AgentDrawingManager extends BaseAgentManager {
	private readonly bounds = atom<Box | null>('current drawing bounds', null)
	private readonly edits = new Set<TLShapeId>()
	private page?: string
	private timer?: ReturnType<typeof setTimeout>
	private following = false
	private moving = false
	private nextUpdate = 0
	private moved = false

	getBounds() {
		const bounds = this.bounds.get()
		return this.page === this.agent.editor.getCurrentPageId() ? bounds : null
	}

	begin() {
		this.reset()
		const { editor } = this.agent
		this.page = editor.getCurrentPageId()
		this.following = true
		editor.on('stop-camera-animation', this.onCameraChange)
		editor.on('before-event', this.onInput)
	}

	private onCameraChange = () => {
		if (!this.moving) this.following = false
	}

	private onInput = (event: TLEventInfo) => {
		if (event.type === 'wheel' || event.type === 'pinch' || event.name === 'pointer_down') {
			this.following = false
		}
	}

	changed(diff: RecordsDiff<TLRecord>) {
		if (!this.page) return
		let changed = false
		for (const [, record] of Object.values(diff.updated)) {
			if (record.typeName !== 'shape') continue
			this.edits.add(record.id)
			changed = true
		}
		if (!changed && !Object.values(diff.added).some(r => r.typeName === 'shape') &&
			!Object.values(diff.removed).some(r => r.typeName === 'shape')) return
		if (this.timer !== undefined) return
		// Coalesce bursts without postponing the first pan until generation ends.
		this.timer = setTimeout(() => {
			this.timer = undefined
			this.nextUpdate = performance.now() + 320
			this.frame(false)
		}, Math.max(40, this.nextUpdate - performance.now()))
	}

	private frame(final: boolean) {
		const { editor, lints } = this.agent
		if (editor.isDisposed || editor.getCurrentPageId() !== this.page) return
		const created = lints.getCreatedShapeIds()
		const ids = (created.length ? created : [...this.edits]).filter(id =>
			editor.getShape(id)?.opacity && editor.isShapeInPage(id))
		const bounds = ids.length ? editor.getShapesPageBounds(ids) : null
		this.bounds.set(bounds?.clone() ?? null)
		if (!bounds || !this.following || editor.inputs.getIsPointing() || editor.getInstanceState().followingUserId) return
		const screen = editor.getViewportScreenBounds()
		const zoom = editor.getZoomLevel()
		const view = editor.getViewportPageBounds()
		const inset = Math.min(144, screen.w * 0.24, screen.h * 0.28)
		const targetZoom = Math.min(1, (screen.w - inset) / Math.max(1, bounds.w),
			(screen.h - inset) / Math.max(1, bounds.h))
		const offset = Math.max(Math.abs(view.center.x - bounds.center.x) / view.w,
			Math.abs(view.center.y - bounds.center.y) / view.h)
		const clipped = !view.includes(bounds.clone().expandBy(inset * 0.32 / zoom))
		// From a zoomed-out overview, focus once a few shapes establish the
		// new diagram. Leave small in-place edits alone.
		const overview = !this.moved && created.length >= (final ? 2 : 3) && zoom < targetZoom * 0.75
		if (!clipped && !overview && !(final && this.moved && offset > 0.12)) return
		this.moving = true
		try {
			editor.zoomToBounds(bounds, {
				inset, targetZoom: final || !this.moved ? 1 : Math.min(1, zoom),
				...(window.matchMedia('(prefers-reduced-motion: reduce)').matches
					? { immediate: true } : { animation: { duration: 240 } }),
			})
			this.moved = true
		} finally { this.moving = false }
	}

	finish() {
		if (this.page && (this.timer !== undefined || this.bounds.get())) this.frame(true)
		this.reset()
	}

	reset() {
		clearTimeout(this.timer)
		this.timer = undefined
		this.nextUpdate = 0
		this.edits.clear()
		this.bounds.set(null)
		this.moved = false
		this.following = false
		if (!this.page) return
		this.page = undefined
		this.agent.editor.off('stop-camera-animation', this.onCameraChange)
		this.agent.editor.off('before-event', this.onInput)
	}
}
