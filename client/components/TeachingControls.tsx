import { BookOpen, ChevronRight, MoreHorizontal, Pause, Play, RotateCcw, SkipForward, Volume2, X } from 'lucide-react'
import { useValue } from 'tldraw'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { Button } from './ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu'

/** One compact lesson row, sharing the composer surface. Detail lives in chat. */
export function TeachingControls() {
	const agent = useAgent()
	const state = useValue('composer lesson', () => agent.teaching.getState(), [agent])
	const draft = useValue('composer lesson draft', () => agent.teaching.getDraft(), [agent])
	const open = useValue('lesson outline disclosure', () => agent.teaching.getOpenOutline(), [agent])
	const readAloud = useValue('lesson narration', () => agent.teaching.getReadAloud(), [agent])
	const voice = useValue('lesson voice enabled', () => agent.voice.getState().active, [agent])
	const generating = useValue('lesson generating', () => agent.requests.isGenerating(), [agent])
	if (!state && !draft) return null
	const id = draft?.id ?? state!.plan.id
	const title = draft?.title ?? state!.plan.title
	const playing = !draft && state?.status === 'playing'
	const complete = !draft && state?.status === 'complete'
	const ready = state?.status === 'ready' || state?.status === 'waiting'
	const question = !draft && state?.phase === 'question' && state.plan.steps[state.stepIndex]?.question
	const label = draft ? draft.status === 'preparing' ? 'Preparing lesson' : 'Preparation saved'
		: complete ? 'Lesson complete' : `Step ${state!.stepIndex + 1} of ${state!.plan.steps.length}`
	return <div>
	<div className="composer-lesson-row">
		<Button type="button" variant="ghost" size="sm" className="h-auto min-w-0 flex-1 justify-start gap-2 px-1 py-1.5 text-left" aria-expanded={open === id}
			onClick={() => agent.teaching.setOpenOutline(open === id ? null : id)} title={`Show lesson outline: ${title}`}>
			<BookOpen className="size-3.5" /><span className="min-w-0 flex-1"><span className="block truncate">{title}</span>
			<span className="block text-xs font-normal text-muted-foreground">{label}</span></span>
			<ChevronRight className={`size-3.5 transition-transform motion-reduce:transition-none ${open === id ? 'rotate-90' : ''}`} />
		</Button>
		<Button type="button" size="icon-sm" disabled={(generating && !playing) || (complete && !agent.teaching.canRestart())} aria-label={playing ? 'Pause lesson' : draft ? 'Resume lesson preparation' : complete ? 'Replay lesson' : ready ? 'Next step' : 'Resume lesson'}
			title={playing ? 'Pause lesson' : draft ? 'Resume preparation' : complete ? 'Replay lesson' : ready ? 'Next step' : 'Resume lesson'}
			onClick={() => draft ? agent.teaching.resumeDraft() : playing ? agent.teaching.pause() : complete ? agent.teaching.restart() : ready ? agent.teaching.next() : agent.teaching.resume()}>
			{playing ? <Pause /> : ready && !complete ? <SkipForward /> : <Play />}
		</Button>
		<DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon-sm" aria-label="Lesson options"><MoreHorizontal /></Button></DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="app-ui">
				{!draft && <DropdownMenuItem disabled={generating || !agent.teaching.canRestart()} onSelect={() => agent.teaching.restart()}><RotateCcw />Restart lesson</DropdownMenuItem>}
				{!draft && <DropdownMenuItem disabled={voice} onSelect={() => agent.teaching.setReadAloud(!readAloud)}><Volume2 />{readAloud ? 'Turn off read aloud' : 'Read aloud'}</DropdownMenuItem>}
				<DropdownMenuItem onSelect={() => draft ? agent.teaching.discardDraft() : agent.teaching.stop()}><X />{draft ? 'Discard preparation' : 'Close lesson'}</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	</div>
	{question && <p className="composer-lesson-question"><strong>Your turn</strong> {question}</p>}
	{state?.error && <p className="mb-2 px-1 text-xs leading-5 text-destructive" role="alert">{state.error}</p>}
	</div>
}
