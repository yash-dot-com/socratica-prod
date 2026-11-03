import { Box, FileHelpers } from 'tldraw'
import { ScreenshotPart } from '../../shared/schema/PromptPartDefinitions'
import { AgentRequest } from '../../shared/types/AgentRequest'
import { PromptPartUtil, registerPromptPartUtil } from './PromptPartUtil'
import { prepareMathShapes, applyMathMeasurements } from '../math/prepareMathShapes'

export const ScreenshotPartUtil = registerPromptPartUtil(
	class ScreenshotPartUtil extends PromptPartUtil<ScreenshotPart> {
		static override type = 'screenshot' as const

		override async getPart(request: AgentRequest): Promise<ScreenshotPart> {
			const { editor } = this

			// Keep the requested board area fixed while the user pans independently.
			const contextBoundsBox = Box.From(request.bounds)
			if (![contextBoundsBox.x, contextBoundsBox.y, contextBoundsBox.w, contextBoundsBox.h].every(Number.isFinite)
				|| contextBoundsBox.w <= 0 || contextBoundsBox.h <= 0) {
				throw new Error('The inspection area must have finite, positive dimensions.')
			}
			const shapes = editor.getCurrentPageShapesSorted().filter((shape) => {
				const bounds = editor.getShapeMaskedPageBounds(shape)
				return bounds && contextBoundsBox.collides(bounds)
			})
			if (shapes.length === 0) return { type: 'screenshot', screenshot: '' }

			// Off-screen equations do not need typesetting for this inspection.
			const prepared = await prepareMathShapes(editor, shapes.map((shape) => shape.id))
			if (editor.isDisposed) throw new DOMException('Editor closed.', 'AbortError')
			if (prepared.length) {
				this.agent.setIsActingOnEditor(true)
				try { editor.run(() => applyMathMeasurements(editor, prepared), { history: 'ignore' }) }
				finally { this.agent.setIsActingOnEditor(false) }
			}
			// Bound the bitmap before rasterization, not after allocating an enormous canvas.
			const scale = Math.min(1, 1600 / Math.max(contextBoundsBox.w, contextBoundsBox.h),
				Math.sqrt(1500000 / contextBoundsBox.w / contextBoundsBox.h))
			await new Promise<void>((resolve) => setTimeout(resolve, 0))

			const result = await editor.toImage(shapes.map((shape) => shape.id), {
				format: 'jpeg',
				quality: 0.85,
				background: true,
				bounds: contextBoundsBox,
				padding: 0,
				pixelRatio: 1,
				scale,
			})

			return {
				type: 'screenshot',
				screenshot: await FileHelpers.blobToDataUrl(result.blob),
			}
		}
	}
)
