import { LoaderCircle, MoreHorizontal, Pause, Play, RotateCcw, SkipForward, Volume2, X } from 'lucide-react'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useValue } from 'tldraw'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { Button } from './ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu'

export function TeachingControls() {
	const agent = useAgent()
	const state = useValue('current lesson step', () => agent.teaching.getState(), [agent])
	const draft = useValue('lesson preparation', () => agent.teaching.getDraft(), [agent])
	const readAloud = useValue('lesson read aloud', () => agent.teaching.getReadAloud(), [agent])
	const voice = useValue('lesson voice enabled', () => agent.voice.getState().active, [agent])
	const generating = useValue('lesson generating', () => agent.requests.isGenerating(), [agent])
	if (draft?.status === 'preparing' || (!draft && (!state || state.status === 'complete'))) return null

	const step = draft ? undefined : state?.plan.steps[state.stepIndex]
	const playing = !draft && state?.status === 'playing'
	const waiting = !draft && state?.phase === 'question'
	const ready = waiting || state?.status === 'ready'
	const question = waiting ? step?.question : undefined
	const narration = step?.narration
	const caption = draft ? 'Finish this lesson' : `Step ${state!.stepIndex + 1} of ${state!.plan.steps.length}`
	const action = playing ? 'Pause' : waiting ? 'Skip question' : ready && !draft ? 'Next step' : 'Resume'
	const run = (fn: () => void) => { try { fn() } catch (error) { agent.onError(error) } }

	return <LessonStepPane stepKey={step?.id ?? draft?.id} caption={caption}>
		<div className="composer-lesson-row">
			<div className="active-lesson-copy">
				<span aria-hidden="true">{caption}</span>
				<strong>{draft?.title ?? step?.intent}</strong>
			</div>
			<Button type="button" variant="secondary" size="sm" disabled={generating && !playing}
				onClick={() => run(() => draft ? agent.teaching.resumeDraft() : playing ? agent.teaching.pause() : ready ? agent.teaching.next() : agent.teaching.resume())}>
				{generating && !playing ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : playing ? <Pause /> : ready && !draft ? <SkipForward /> : <Play />}
				{action}
			</Button>
			<DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon-sm" aria-label="Lesson options"><MoreHorizontal /></Button></DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="app-ui">
					{!draft && <>
						<DropdownMenuItem disabled={generating || !agent.teaching.canRestart()} onSelect={() => run(() => agent.teaching.restart())}><RotateCcw />Start over</DropdownMenuItem>
						<DropdownMenuItem disabled={voice} onSelect={() => agent.teaching.setReadAloud(!readAloud)}><Volume2 />{readAloud ? 'Turn off read aloud' : 'Read aloud'}</DropdownMenuItem>
					</>}
					<DropdownMenuItem onSelect={() => draft ? agent.teaching.discardDraft() : agent.teaching.stop()}><X />{draft ? 'Discard preparation' : 'Close lesson'}</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
		{question && <p className="composer-lesson-question"><strong>Your turn</strong> {question}</p>}
		{narration && (question
			? <details className="lesson-recap"><summary>Review this step</summary><p className="active-lesson-narration">{narration}</p></details>
			: <p className="active-lesson-narration">{narration}</p>)}
		{state?.error && <p className="active-lesson-error" role="alert">{state.error}</p>}
	</LessonStepPane>
}

function LessonStepPane({ stepKey, caption, children }: { stepKey?: string; caption: string; children: ReactNode }) {
	const pane = useRef<HTMLElement>(null)
	const card = useRef<HTMLDivElement>(null)
	const previousStep = useRef(stepKey)
	useLayoutEffect(() => {
		if (previousStep.current === stepKey) return
		previousStep.current = stepKey
		if (pane.current) pane.current.scrollTop = 0
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
		const animation = card.current?.animate([{ opacity: .55 }, { opacity: 1 }], {
			duration: 160, easing: 'cubic-bezier(0.2, 0, 0, 1)',
		})
		return () => animation?.cancel()
	}, [stepKey])

	return <section className="active-lesson-slot" ref={pane} aria-label="Current lesson step"
		tabIndex={0}>
		<span className="sr-only" role="status">{caption}</span>
		<div ref={card} className="active-lesson" key={stepKey}>{children}</div>
	</section>
}
