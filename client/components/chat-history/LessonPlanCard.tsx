import { useEffect, useRef } from 'react'
import { BookOpen, Check, ChevronRight, Circle, LoaderCircle } from 'lucide-react'
import { useValue } from 'tldraw'
import type { TeachAction } from '../../../shared/schema/AgentActionSchemas'
import type { ChatHistoryActionItem } from '../../../shared/types/ChatHistoryItem'
import type { Streaming } from '../../../shared/types/Streaming'
import { useAgent } from '../../agent/TldrawAgentAppProvider'
import { BoardReferences } from './BoardReferences'
import { Button } from '../ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible'

export function LessonPlanCard({ action }: { action: Streaming<TeachAction> }) {
	const agent = useAgent()
	const record = useValue('saved record for lesson card', () => {
		const records = agent.teaching.getLibrary()
		const index = agent.chat.getHistory().findIndex((item) => item.type === 'action' && item.action === action)
		return records.find((item) => item.historyStart === index && item.state.plan.id === action.plan?.id)
			?? records.find((item) => item.state.plan.id === action.plan?.id)
	}, [agent, action])
	if (!record) return <LessonOutlineFallback action={action} />
	if (!action.complete) return null
	return <button type="button" className="lesson-chat-link" onClick={() => agent.teaching.openLibrary('transcript', record.id)}>
		<span className="saved-lesson-icon"><BookOpen aria-hidden="true" /></span>
		<span className="saved-lesson-copy"><strong>{record.state.plan.title}</strong><small>View lesson</small></span>
		<ChevronRight aria-hidden="true" />
	</button>
}

function LessonOutlineFallback({ action }: { action: Streaming<TeachAction> }) {
	const agent = useAgent()
	const ref = useRef<HTMLDivElement>(null)
	const state = useValue('inline lesson progress', () => agent.teaching.getState(), [agent])
	const draft = useValue('inline preparation checkpoint', () => agent.teaching.getDraft(), [agent])
	const openId = useValue('inline lesson disclosure', () => agent.teaching.getOpenOutline(), [agent])
	const generating = useValue('inline preparation active', () => agent.requests.isGenerating(), [agent])
	const id = action.plan?.id ?? 'preparation'
	const open = openId === id
	const messages = useValue('lesson step conversation', () => {
		if (!open) return []
		const history = agent.chat.getHistory()
		const start = history.findIndex((item) => item.type === 'action' && item.action === action)
		const end = history.findIndex((item, index) => index > start && item.type === 'action' && item.action._type === 'teach')
		return history.filter((item, index): item is ChatHistoryActionItem => item.type === 'action' && (
			item.lesson?.planId === id || (!item.lesson && index > start && (end < 0 || index < end) && item.action._type === 'message')
		))
	}, [agent, id, open, action])
	useEffect(() => { if (open) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' }) }, [open])
	const current = state?.plan.id === id ? state : null
	const saved = draft?.id === id ? draft : null
	const steps = action.complete ? action.plan.steps : saved?.steps ?? []
	const busy = !action.complete && saved?.status === 'preparing' && generating
	const title = action.plan?.title || 'Preparing lesson'
	return <Collapsible ref={ref} open={open} onOpenChange={(value) => agent.teaching.setOpenOutline(value ? id : null)} className="lesson-plan-card">
		<CollapsibleTrigger asChild><Button type="button" variant="ghost" className="h-auto w-full justify-start rounded-xl px-3 py-3 text-left whitespace-normal">
			{busy ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" /> : <BookOpen className="size-4 text-primary" />}
			<span className="min-w-0 flex-1"><span className="block text-sm font-medium">{title}</span>
				<span className="mt-0.5 block text-xs font-normal text-muted-foreground">{busy ? 'Preparing · your steps are being saved' : !action.complete ? 'Preparation interrupted' : current ? current.status === 'complete' ? 'Lesson complete' : `Step ${current.stepIndex + 1} of ${steps.length}` : `${steps.length} steps`} · {open ? 'Hide outline' : 'Show outline'}</span>
			</span><ChevronRight className={`size-4 transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} />
		</Button></CollapsibleTrigger>
		<CollapsibleContent><ol className="space-y-2 border-t px-3 py-3">
			{steps.map((step, index) => {
				const entry = messages.findLast((message) => message.lesson?.kind !== 'discussion' && (message.lesson?.stepId === step.id || (!message.lesson && message.action._type === 'message' && message.action.text === step.narration + (step.question ? `\n\n${step.question}` : ''))))
				const presented = !!entry || current?.presentedSteps.includes(step.id)
				const completed = !!current && (current.status === 'complete' || index < current.stepIndex)
				return <li key={step.id} className="min-w-0">
					<details className="group rounded-lg px-1 py-1">
						<summary className="flex cursor-pointer list-none items-start gap-2 text-sm focus-visible:outline-2 focus-visible:outline-ring">
							{completed ? <Check className="mt-0.5 size-3.5 shrink-0 text-primary" /> : <Circle className={`mt-0.5 size-3.5 shrink-0 ${current?.stepIndex === index ? 'fill-primary/15 text-primary' : 'text-muted-foreground'}`} />}
							<span className="min-w-0 flex-1">{index + 1}. {step.intent}</span><ChevronRight className="mt-0.5 size-3.5 shrink-0 transition-transform group-open:rotate-90 motion-reduce:transition-none" />
						</summary>
						<div className="pb-1 pl-5 pt-2 text-sm leading-6 text-muted-foreground">
							{presented ? <><p>{step.narration}</p>{step.question && <p className="mt-2 text-foreground">{step.question}</p>}
								{!!entry?.boardReferences?.length && <BoardReferences references={entry.boardReferences} />}</> : <p>{action.complete ? 'Upcoming step. Its explanation and diagram links will appear here when presented.' : 'Saved preparation. This step has not run yet.'}</p>}
						</div>
					</details>
				</li>
			})}
			{steps.length === 0 && <li className="text-xs leading-5 text-muted-foreground">{busy ? 'Creating the first complete step…' : 'No complete steps were saved yet. Resume to finish the plan.'}</li>}
		</ol>
		{saved && !busy && <div className="flex gap-2 border-t px-3 py-2"><Button type="button" size="sm" disabled={generating} onClick={() => agent.teaching.resumeDraft()}>Resume preparation</Button><Button type="button" size="sm" variant="ghost" onClick={() => agent.teaching.discardDraft()}>Discard</Button></div>}
		</CollapsibleContent>
	</Collapsible>
}
