import type { TeachingPart } from '../../shared/schema/PromptPartDefinitions'
import { PromptPartUtil, registerPromptPartUtil } from './PromptPartUtil'

export const TeachingPartUtil = registerPromptPartUtil(
	class TeachingPartUtil extends PromptPartUtil<TeachingPart> {
		static override type = 'teaching' as const
		override getPart(): TeachingPart {
			const state = this.agent.teaching.getState()
			if (!state) return { type: 'teaching', lesson: null }
			const step = state.plan.steps[state.stepIndex]
			return { type: 'teaching', lesson: {
				id: state.plan.id, title: state.plan.title, strategy: state.plan.strategy,
				status: state.status, phase: state.phase, stepIndex: state.stepIndex,
				steps: state.plan.steps.map(({ id, intent }) => ({ id, intent })),
				narration: state.presentedSteps.includes(step.id) ? step.narration : '',
				question: state.phase === 'question' ? step.question : undefined,
				equationTargets: Object.fromEntries(Object.entries(state.equations)
					.map(([id, equation]) => [id, equation.targets])),
			} }
		}
	}
)
