import { createShapeId } from 'tldraw'
import type { SetShapeDepthAction } from '../../shared/schema/AgentActionSchemas'
import type { Streaming } from '../../shared/types/Streaming'
import type { AgentHelpers } from '../AgentHelpers'
import { applyDepthCommand } from '../components/boardDepthCommand'
import { AgentActionUtil, registerActionUtil } from './AgentActionUtil'

export const SetShapeDepthActionUtil = registerActionUtil(
	class extends AgentActionUtil<SetShapeDepthAction> {
		static override type = 'setShapeDepth' as const

		override getInfo(action: Streaming<SetShapeDepthAction>) {
			return { icon: 'cursor' as const, description: action.intent ?? 'Change drawing depth' }
		}

		override sanitizeAction(action: Streaming<SetShapeDepthAction>, helpers: AgentHelpers) {
			action.shapeIds = helpers.ensureShapeIdsExist(action.shapeIds ?? [])
			return action
		}

		override applyAction(action: Streaming<SetShapeDepthAction>) {
			if (!action.complete || !action.mode || !action.shapeIds?.length) return
			applyDepthCommand(this.editor, action.mode, '', action.shapeIds.map(id => createShapeId(id)))
		}
	}
)
