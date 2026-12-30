import { Box } from 'tldraw'
import { CanvasLintsPart } from '../../shared/schema/PromptPartDefinitions'
import { AgentRequest } from '../../shared/types/AgentRequest'
import { AgentHelpers } from '../AgentHelpers'
import { PromptPartUtil, registerPromptPartUtil } from './PromptPartUtil'

export const CanvasLintsPartUtil = registerPromptPartUtil(
	class CanvasLintsPartUtil extends PromptPartUtil<CanvasLintsPart> {
		static override type = 'canvasLints' as const

		override getPart(request: AgentRequest, _helpers: AgentHelpers): CanvasLintsPart {
			const { editor, agent } = this
			if (!editor) return { type: 'canvasLints', lints: [] }

			// Working mode already tracks the shapes that need inspection.
			const contextBoundsBox = Box.From(request.bounds)
			const shapesToCheck =
				agent.mode.getCurrentModeType() === 'working'
					? agent.lints.getCreatedShapes()
					: editor.getCurrentPageShapesSorted().filter(shape => {
						const bounds = editor.getShapeMaskedPageBounds(shape)
						return bounds && contextBoundsBox.includes(bounds)
					})

			// Get unsurfaced lints and mark them as surfaced
			const lints = agent.lints.getUnsurfacedLintsForShapes(shapesToCheck)
			agent.lints.markLintsAsSurfaced(lints)

			return {
				type: 'canvasLints',
				lints,
			}
		}
	}
)
