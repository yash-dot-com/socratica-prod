import { MessageAction } from '../../shared/schema/AgentActionSchemas'
import { Streaming } from '../../shared/types/Streaming'
import { AgentActionUtil, registerActionUtil } from './AgentActionUtil'

export const MessageActionUtil = registerActionUtil(
	class MessageActionUtil extends AgentActionUtil<MessageAction> {
		static override type = 'message' as const

		override applyAction(action: Streaming<MessageAction>) {
			if (!action.complete || !this.agent.voice.getState().active) return
			const lesson = this.agent.teaching.getState()
			// The player speaks its own narration after rendering; avoid reading it twice.
			if (lesson?.status === 'playing' && lesson.phase === 'narration') return
			this.agent.voice.enqueueReply(action.text)
		}

		override getInfo(action: Streaming<MessageAction>) {
			return {
				description: action.text ?? '',
				canGroup: () => false,
			}
		}
	}
)
