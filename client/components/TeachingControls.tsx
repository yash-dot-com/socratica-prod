import { Dialog } from '@base-ui/react/dialog'
import { BookOpen01Icon, PauseIcon, PlayIcon, ReloadIcon, SkipForwardIcon, Tick02Icon, VolumeHighIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useRef, useState, type ReactNode } from 'react'
import { useValue } from 'tldraw'
import type { SavedLesson } from '../../shared/types/Teaching'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { QueueStep } from './ai-elements/activity'
import { ProgressText } from './ai-elements/loading'
import { BoardReferences } from './chat-history/BoardReferences'
import { Button } from './ui/button'
import { ConfirmAction } from './ui/confirm-action'
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceDescription, TraceIcon, TraceLine, TraceTitle } from './ui/trace'

function LessonOutline({ title, detailTitle = title, progress, status, action, children }: {
	title: string; detailTitle?: string; progress?: ReactNode; status?: 'running' | 'error'; action?: ReactNode; children: ReactNode
}) {
	const [open, setOpen] = useState(false)
	const label = open ? 'Lesson outline' : title
	return <TraceCollapsible open={open} onOpenChange={setOpen} className="lesson-outline">
		<div className="lesson-row">
			<TraceCollapsibleTrigger render={<Button type="button" variant="secondary" size="sm" />} className="lesson-summary" title={detailTitle}>
				<TraceLine status={status}>
					<TraceIcon><HugeiconsIcon icon={BookOpen01Icon} strokeWidth={1.7} /></TraceIcon>
					<TraceTitle>{status === 'running' ? <ProgressText>{label}</ProgressText> : label}</TraceTitle>
					{progress && <TraceDescription>{progress}</TraceDescription>}
				</TraceLine>
			</TraceCollapsibleTrigger>
			{action}
		</div>
		<TraceCollapsibleContent>
			<p className="lesson-outline-title">{detailTitle}</p>
			{children}
		</TraceCollapsibleContent>
	</TraceCollapsible>
}

function RestartLessonDialog({ disabled, onRestart }: { disabled: boolean; onRestart(): void }) {
	const trigger = useRef<HTMLButtonElement>(null)
	const keepProgress = useRef<HTMLButtonElement>(null)
	const [panel, setPanel] = useState<HTMLElement | null>(null)

	return <Dialog.Root modal="trap-focus" onOpenChange={open => {
		if (open) setPanel(trigger.current?.closest<HTMLElement>('.chat-panel') ?? null)
	}}>
		<Dialog.Trigger ref={trigger} disabled={disabled} render={<Button variant="destructive-outline" size="sm" />}>
			Start over…<HugeiconsIcon data-icon="inline-end" aria-hidden="true" icon={ReloadIcon} />
		</Dialog.Trigger>
		{panel && <Dialog.Portal container={panel} className="lesson-restart-layer">
			<Dialog.Backdrop className="lesson-restart-backdrop" />
			<Dialog.Popup className="lesson-restart-popup" initialFocus={keepProgress}>
				<Dialog.Title className="font-semibold">Restart lesson?</Dialog.Title>
				<Dialog.Description className="text-muted-foreground">This resets your progress to the first step.</Dialog.Description>
				<div className="confirm-action-choices">
					<Dialog.Close ref={keepProgress} render={<Button size="sm" variant="outline" />}>Keep progress</Dialog.Close>
					<Dialog.Close disabled={disabled} onClick={onRestart} render={<Button size="sm" variant="destructive" />}>Start over</Dialog.Close>
				</div>
			</Dialog.Popup>
		</Dialog.Portal>}
	</Dialog.Root>
}

export function TeachingControls({ focusComposer }: { focusComposer(): void }) {
	const agent = useAgent()
	const state = useValue('current lesson step', () => agent.teaching.getState(), [agent])
	const draft = useValue('lesson preparation', () => agent.teaching.getDraft(), [agent])
	const readAloud = useValue('lesson read aloud', () => agent.teaching.getReadAloud(), [agent])
	const voice = useValue('lesson voice enabled', () => agent.voice.getState().active, [agent])
	const generating = useValue('lesson generating', () => agent.requests.isGenerating(), [agent])
	const lesson = !draft && state?.status !== 'complete' ? state : null
	if (!draft && !lesson) return null

	const step = lesson?.plan.steps[lesson.stepIndex]
	const playing = lesson?.status === 'playing'
	const question = !playing && lesson?.phase === 'question' ? step?.question : undefined
	const canAdvance = lesson?.phase === 'done' || lesson?.status === 'ready' || (lesson?.status === 'paused'
		&& lesson.phase === 'narration' && step && !step.question && lesson.explainedSteps?.includes(step.id))
	const starting = lesson?.stepIndex === 0 && lesson.operationIndex === 0 && lesson.phase === 'board' && !playing
	const preparing = draft?.status === 'preparing'
	const steps = draft?.steps ?? lesson?.plan.steps ?? []
	const index = lesson?.stepIndex ?? 0
	const title = preparing ? 'Planning lesson…' : draft?.title ?? lesson?.plan.title ?? 'Lesson plan'
	const progress = lesson && <>
		<span aria-hidden="true">{index + 1}/{steps.length}</span>
		<span className="sr-only">Step {index + 1} of {steps.length}</span>
	</>
	const finishing = !playing && !question && canAdvance && index === steps.length - 1
	const [action, actionIcon] = draft ? ['Resume planning', PlayIcon]
		: playing ? ['Pause', PauseIcon]
		: finishing ? ['Finish lesson', Tick02Icon]
		: canAdvance ? ['Next step', SkipForwardIcon]
		: [starting ? 'Start lesson' : 'Resume', PlayIcon]
	const run = (fn: () => void) => { try { fn() } catch (error) { agent.onError(error) } }

	return <section className="lesson-inline" aria-label="Current lesson">
		<LessonOutline key={draft ? `draft-${draft.id}` : lesson?.libraryId} title={title} detailTitle={draft?.title || title} progress={progress}
			status={preparing || playing ? 'running' : lesson?.status === 'error' ? 'error' : undefined}
			action={<>
				{!preparing && !question && <Button type="button" variant={playing ? 'outline' : 'default'} size="sm" disabled={generating && !playing}
					onClick={() => run(() => {
						if (draft) agent.teaching.resumeDraft()
						else if (playing) agent.teaching.pause()
						else if (canAdvance) { agent.teaching.next(); focusComposer() }
						else agent.teaching.resume()
					})}>
					{action}<HugeiconsIcon data-icon="inline-end" aria-hidden="true" icon={actionIcon} strokeWidth={2} />
				</Button>}
				{lesson && !finishing && <Button type="button" variant="outline" size="sm"
					onClick={() => run(() => { agent.teaching.stop(); focusComposer() })}>End lesson</Button>}
			</>}>
			<Trace>
				{steps.map((item, position) => <QueueStep key={item.id} title={item.intent}
					question={position === index ? question : undefined}
					status={position < index || position === index && lesson?.phase === 'done' ? 'done'
						: !lesson || position !== index || starting ? 'pending' : playing ? 'running' : 'current'} />)}
			</Trace>
			<div className="lesson-actions">
				{question && <Button type="button" variant="outline" size="sm" disabled={generating} onClick={() => run(() => { agent.teaching.next(); focusComposer() })}>Skip question</Button>}
				{lesson && <>
					<RestartLessonDialog disabled={generating || !agent.teaching.canRestart()}
						onRestart={() => run(() => agent.teaching.restart())} />
					<Button type="button" variant="outline" size="sm" disabled={voice} aria-pressed={readAloud}
						onClick={() => run(() => agent.teaching.setReadAloud(!readAloud))}>Read aloud<HugeiconsIcon data-icon="inline-end" aria-hidden="true" icon={readAloud ? Tick02Icon : VolumeHighIcon} /></Button>
				</>}
				{draft && <ConfirmAction label="Discard plan" keepLabel="Keep plan" disabled={generating && !preparing}
					description={preparing ? 'This stops generation and deletes the unfinished plan. A new plan will need to be generated.'
						: 'This deletes the saved draft. A new plan will need to be generated.'}
					onConfirm={() => run(() => {
						if (agent.teaching.getDraft()?.id !== draft.id) return
						agent.teaching.discardDraft()
						focusComposer()
					})} />}
			</div>
		</LessonOutline>
		{lesson?.error && <p className="text-sm text-destructive" role="alert">{lesson.error}</p>}
	</section>
}

export function SavedLessonTrace({ record, onAnswer }: { record: SavedLesson; onAnswer(): void }) {
	const agent = useAgent()
	const generating = useValue('lesson playback available', () => agent.requests.isGenerating(), [agent])
	const progress = record.replayState ?? record.state
	const resume = progress.status !== 'complete' && (!record.progressUnknown || !!record.replayState)
	const run = (fn: () => void) => { try { fn() } catch (error) { agent.onError(error) } }

	return <LessonOutline title={record.state.plan.title} progress={`${record.state.plan.steps.length} steps`}>
		<Trace>
			{record.state.plan.steps.map((step, index) => {
				const references = record.transcript.find(item => item.stepId === step.id)?.references
				const done = !record.progressUnknown && (progress.status === 'complete' || index < progress.stepIndex)
				return <QueueStep key={step.id} title={step.intent} status={done ? 'done' : 'pending'}>
					<div className="lesson-step-reading">
						{record.state.reviewedDiagramSteps?.includes(step.id) && <p className="text-xs text-muted-foreground">Diagram reviewed</p>}
						<p className="lesson-step-copy">{step.narration}</p>
						{step.question && <p className="lesson-step-copy lesson-step-question">{step.question}</p>}
					</div>
					<div className="lesson-actions">
						<Button type="button" size="xs" variant="outline" disabled={generating}
							onClick={() => run(() => { agent.teaching.replayLesson(record.id, index); onAnswer() })}>Play step</Button>
						<Button type="button" size="xs" variant="outline" disabled={generating}
							onClick={() => run(() => { agent.voice.cancelReply(); agent.teaching.askAboutLesson(record.id, index); onAnswer() })}>Ask about this</Button>
						{!!references?.length && <BoardReferences references={references} />}
					</div>
				</QueueStep>
			})}
		</Trace>
		<div className="lesson-actions">
			<Button type="button" size="sm" variant="secondary" disabled={generating} onClick={() => run(() => {
				if (resume) agent.teaching.resumeLesson(record.id)
				else agent.teaching.replayLesson(record.id)
				onAnswer()
			})}>
				{resume ? 'Resume lesson' : 'Replay lesson'}<HugeiconsIcon data-icon="inline-end" aria-hidden="true" icon={resume ? PlayIcon : ReloadIcon} />
			</Button>
		</div>
	</LessonOutline>
}
