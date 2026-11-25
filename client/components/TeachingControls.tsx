import { LoaderCircle, MoreHorizontal, Pause, Play, RotateCcw, SkipForward, Volume2, X } from 'lucide-react'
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
	const narration = step && !waiting && state?.presentedSteps.includes(step.id) ? step.narration : undefined
	const caption = draft ? 'Finish this lesson' : `Step ${state!.stepIndex + 1} of ${state!.plan.steps.length}`
	const action = playing ? 'Pause' : ready && !draft ? 'Next step' : 'Resume'
	const run = (fn: () => void) => { try { fn() } catch (error) { agent.onError(error) } }

	return <section className="active-lesson" aria-label="Current lesson step">
		<div className="composer-lesson-row">
			<div className="active-lesson-copy">
				<span>{caption}</span>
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
		{narration && <p className="active-lesson-narration">{narration}</p>}
		{state?.error && <p className="active-lesson-error" role="alert">{state.error}</p>}
	</section>
}
