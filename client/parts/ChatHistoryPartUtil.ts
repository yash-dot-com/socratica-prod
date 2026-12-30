import { structuredClone } from 'tldraw'
import { ChatHistoryPart } from '../../shared/schema/PromptPartDefinitions'
import { AgentRequest } from '../../shared/types/AgentRequest'
import { AgentHelpers } from '../AgentHelpers'
import { PromptPartUtil, registerPromptPartUtil } from './PromptPartUtil'

export const ChatHistoryPartUtil = registerPromptPartUtil(
	class ChatHistoryPartUtil extends PromptPartUtil<ChatHistoryPart> {
		static override type = 'chatHistory' as const

		override async getPart(_request: AgentRequest, helpers: AgentHelpers) {
			// The worker reads action instructions, never the editor's before/after
			// records. Keep those local to the drawing preview and persisted history.
			const history = this.agent.chat.getHistory().map(item => {
				if (item.type === 'action') return { ...item, diff: { added: {}, updated: {}, removed: {} } }
				if (item.type !== 'prompt' || !item.contextItems.length) return item
				const contextItems = structuredClone(item.contextItems).map(contextItem =>
					helpers.roundContextItem(helpers.applyOffsetToContextItem(contextItem)))
				return { ...item, contextItems }
			})

			return {
				type: 'chatHistory' as const,
				history,
			}
		}
	}
)
