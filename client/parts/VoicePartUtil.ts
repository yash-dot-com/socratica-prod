import type { VoicePart } from '../../shared/schema/PromptPartDefinitions'
import { PromptPartUtil, registerPromptPartUtil } from './PromptPartUtil'

export const VoicePartUtil = registerPromptPartUtil(
	class VoicePartUtil extends PromptPartUtil<VoicePart> {
		static override type = 'voice' as const
		override getPart(): VoicePart {
			const state = this.agent.voice.getState()
			return { type: 'voice', active: state.active, muted: state.muted, language: this.agent.voice.getLanguageName(), questionId: state.question?.id }
		}
	}
)
