import { Box, FileHelpers, type BoxModel, type TLShapeId } from 'tldraw'
import { ScreenshotPart } from '../../shared/schema/PromptPartDefinitions'
import { AgentRequest } from '../../shared/types/AgentRequest'
import { PromptPartUtil, registerPromptPartUtil } from './PromptPartUtil'
import { prepareMathShapes, applyMathMeasurements } from '../math/prepareMathShapes'

// Media and embeds can change their appearance without a document edit.
const staticShapes = new Set(['geo', 'text', 'math', 'arrow', 'draw', 'line', 'note', 'frame', 'highlight', 'group'])

export const ScreenshotPartUtil = registerPromptPartUtil(
	class ScreenshotPartUtil extends PromptPartUtil<ScreenshotPart> {
		static override type = 'screenshot' as const
		#lastCapture?: { key: string; screenshot: string }

		#warming?: { key: string; result: Promise<string> }

		warm() {
			if (this.#warming || this.editor.isDisposed || this.agent.requests.isGenerating()) return
			// Never alter the board, consume prompt parts or contact the provider while typing.
			void this.#capture(this.editor.getViewportPageBounds(), true).catch(() => {})
		}

		override getPart(request: AgentRequest) {
			return this.#capture(request.bounds, false)
		}

		async #capture(bounds: BoxModel, speculative: boolean): Promise<ScreenshotPart> {
			const { editor } = this

			// Keep the requested board area fixed while the user pans independently.
			const contextBoundsBox = Box.From(bounds)
			if (![contextBoundsBox.x, contextBoundsBox.y, contextBoundsBox.w, contextBoundsBox.h].every(Number.isFinite)
				|| contextBoundsBox.w <= 0 || contextBoundsBox.h <= 0) {
				throw new Error('The inspection area must have finite, positive dimensions.')
			}
			const shapes = editor.getCurrentPageShapesSorted().filter((shape) => {
				const bounds = editor.getShapeMaskedPageBounds(shape)
				return bounds && contextBoundsBox.collides(bounds)
			})
			if (shapes.length === 0) return { type: 'screenshot', screenshot: '' }

			const captureKey = () => {
				const query = editor.store.query
				const { x, y, w, h } = contextBoundsBox
				return JSON.stringify([editor.getCurrentPageId(), x, y, w, h, editor.getCurrentThemeId(),
					editor.user.getIsDarkMode(), Array.from(document.fonts, face => [face.family, face.status]),
					query.filterHistory('shape').get(), query.filterHistory('binding').get(), query.filterHistory('asset').get()])
			}
			const key = shapes.every(shape => staticShapes.has(shape.type))
				? captureKey() : null
			if (key && this.#lastCapture?.key === key) return { type: 'screenshot', screenshot: this.#lastCapture.screenshot }

			const ids = shapes.map(shape => shape.id)
			if (speculative) {
				if (!key || shapes.some(shape => shape.type === 'math')) return { type: 'screenshot', screenshot: '' }
				const result = this.#export(ids, contextBoundsBox)
				this.#warming = { key, result }
				try {
					const screenshot = await result
					if (!editor.isDisposed && key === captureKey()) this.#lastCapture = { key, screenshot }
					return { type: 'screenshot', screenshot }
				} finally { this.#warming = undefined }
			}
			if (key && this.#warming?.key === key) {
				const screenshot = await this.#warming.result.catch(() => null)
				if (editor.isDisposed) throw new DOMException('Editor closed.', 'AbortError')
				if (key !== captureKey()) return this.#capture(bounds, false)
				if (screenshot) return { type: 'screenshot', screenshot }
			}

			// Off-screen equations do not need typesetting for this inspection.
			const prepared = await prepareMathShapes(editor, ids)
			if (editor.isDisposed) throw new DOMException('Editor closed.', 'AbortError')
			if (prepared.length) {
				this.agent.setIsActingOnEditor(true)
				try { editor.run(() => applyMathMeasurements(editor, prepared), { history: 'ignore' }) }
				finally { this.agent.setIsActingOnEditor(false) }
			}
			const screenshot = await this.#export(ids, contextBoundsBox)
			// Never reuse an export if shapes, fonts or math measurements changed mid-render.
			if (key && !editor.isDisposed && key === captureKey()) this.#lastCapture = { key, screenshot }
			return { type: 'screenshot', screenshot }
		}

		async #export(ids: TLShapeId[], contextBoundsBox: Box) {
			const { editor } = this
			// Bound the bitmap before rasterization, not after allocating an enormous canvas.
			const scale = Math.min(1, 1600 / Math.max(contextBoundsBox.w, contextBoundsBox.h),
				Math.sqrt(1500000 / contextBoundsBox.w / contextBoundsBox.h))
			await new Promise<void>((resolve) => setTimeout(resolve, 0))

			const result = await editor.toImage(ids, {
				format: 'jpeg',
				quality: 0.85,
				background: true,
				bounds: contextBoundsBox,
				padding: 0,
				pixelRatio: 1,
				scale,
			})

			return FileHelpers.blobToDataUrl(result.blob)
		}
	}
)
