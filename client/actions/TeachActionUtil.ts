import { TeachAction, LessonControlAction } from '../../shared/schema/AgentActionSchemas'
import type { Streaming } from '../../shared/types/Streaming'
import type { AgentHelpers } from '../AgentHelpers'
import { AgentActionUtil, registerActionUtil } from './AgentActionUtil'

export const TeachActionUtil = registerActionUtil(
	class TeachActionUtil extends AgentActionUtil<TeachAction> {
		static override type = 'teach' as const
		override getInfo(action: Streaming<TeachAction>) {
			return { icon: 'note' as const, description: action.complete ? `Lesson prepared: ${action.plan.title}` : 'Preparing lesson…', canGroup: () => false }
		}
		override applyAction(action: Streaming<TeachAction>, helpers: AgentHelpers) {
			if (action.complete) this.agent.teaching.start(action.plan, helpers)
		}
	}
)

export const LessonControlActionUtil = registerActionUtil(
	class LessonControlActionUtil extends AgentActionUtil<LessonControlAction> {
		static override type = 'lesson-control' as const
		override getInfo() { return { description: null } }
		override applyAction(action: Streaming<LessonControlAction>) {
			if (action.complete) this.agent.teaching.control(action.command)
		}
	}
)
