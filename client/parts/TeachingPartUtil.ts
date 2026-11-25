import type { TeachingPart } from '../../shared/schema/PromptPartDefinitions'
import { PromptPartUtil, registerPromptPartUtil } from './PromptPartUtil'

export const TeachingPartUtil = registerPromptPartUtil(
	class TeachingPartUtil extends PromptPartUtil<TeachingPart> {
		static override type = 'teaching' as const
		override getPart(): TeachingPart {
			const current = this.agent.teaching.getState()
			const context = this.agent.teaching.getQuestionContext()
			const review = this.agent.teaching.getReviewContext()
			const reviewStep = review && context ? context.record.state.plan.steps[context.stepIndex] : null
			const frame = reviewStep && context ? context.record.state.operationFrames?.[`${reviewStep.id}:${reviewStep.operations.length - 1}`] : undefined
			const state = review && context ? { ...context.record.state, stepIndex: context.stepIndex, status: 'paused' as const,
				phase: 'narration' as const, equations: frame?.equations ?? {} } : current
			const library = this.agent.teaching.getLibrary().map((record) => ({ id: record.id, title: record.state.plan.title,
				status: record.state.status, stepIndex: record.state.stepIndex, pageId: record.state.pageId,
				createdAt: record.createdAt, progressUnknown: record.progressUnknown, steps: record.state.plan.steps.map(({ id, intent }) => ({ id, intent })) }))
			const draft = this.agent.teaching.getDraft()
			if (!state) return { type: 'teaching', draft, library, review, lesson: null }
			const step = state.plan.steps[state.stepIndex]
			return { type: 'teaching', draft, library, review, lesson: {
				id: state.plan.id, recordId: state.libraryId, title: state.plan.title, strategy: state.plan.strategy,
				status: state.status, phase: state.phase, stepIndex: state.stepIndex,
				steps: state.plan.steps.map(({ id, intent }) => ({ id, intent })),
				narration: review || state.presentedSteps.includes(step.id) ? step.narration : '',
				question: review || state.phase === 'question' ? step.question : undefined,
				boardReferences: review ? this.agent.teaching.getTranscript(review.lessonId).find((entry) => entry.stepId === step.id)?.references : undefined,
				narrationOffset: state.narrationProgress?.stepId === step.id ? state.narrationProgress.offset : 0,
				currentStepExplained: state.explainedSteps?.includes(step.id) ?? (state.phase === 'question' || state.status === 'ready'),
				availableControls: ['continue', 'pause', 'repeat', ...(review || this.agent.teaching.canRestart() ? ['restart'] : []), 'stop'],
				equationTargets: Object.fromEntries(Object.entries(state.equations)
					.map(([id, equation]) => [id, equation.targets])),
			} }
		}
	}
)
