import { TeachAction, LessonControlAction, VoiceControlAction, SavedLessonAction } from '../../shared/schema/AgentActionSchemas'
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
			else this.agent.teaching.captureDraft(action.plan)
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


export const VoiceControlActionUtil = registerActionUtil(
	class VoiceControlActionUtil extends AgentActionUtil<VoiceControlAction> {
		static override type = 'voice-control' as const
		override getInfo() { return { description: null } }
		override applyAction(action: Streaming<VoiceControlAction>) {
			if (!action.complete) return
			if (action.command === 'end') return this.agent.voice.stop()
			else if (action.command === 'mute') return this.agent.voice.toggleMute()
			else return this.agent.voice.retrySpeech()
		}
	}
)

export const SavedLessonActionUtil = registerActionUtil(
	class SavedLessonActionUtil extends AgentActionUtil<SavedLessonAction> {
		static override type = 'saved-lesson' as const
		override getInfo() { return { description: null } }
		override applyAction(action: Streaming<SavedLessonAction>) {
			if (action.complete) this.agent.teaching.libraryControl(action.lessonId, action.command, action.stepId)
		}
	}
)
