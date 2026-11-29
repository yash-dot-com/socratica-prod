import type { ChatHistoryItem } from '../../shared/types/ChatHistoryItem'
import type { TeachingState } from '../../shared/types/Teaching'

/** A replay can reuse both IDs. Only feedback after this presentation counts. */
export function checkpointHistory(state: TeachingState, history: ChatHistoryItem[]) {
	const step = state.plan.steps[state.stepIndex]
	let presented = false
	let submitted = false
	let reviewed = false
	for (const item of history) {
		if (item.type !== 'action' && item.type !== 'prompt') continue
		const sameStep = !!item.lesson && item.lesson.recordId === state.libraryId && item.lesson.stepId === step.id
		if (item.type === 'prompt') {
			if (item.promptSource !== 'self') {
				submitted = sameStep && item.promptSource === 'user' && !!(item.userFacingMessage ?? item.agentFacingMessage).trim()
			}
			continue
		}
		if (!sameStep || !item.lesson || item.action._type !== 'message' || !item.action.complete || !item.action.text?.trim()) continue
		if (item.lesson.kind === 'narration') {
			presented = true
			submitted = false
			reviewed = false
		} else if (submitted && item.lesson.kind === 'discussion') {
			reviewed = true
		}
	}
	return { presented, reviewed }
}
