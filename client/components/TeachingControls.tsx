import { Pause, Play, SkipForward, Volume2, VolumeX, X } from 'lucide-react'
import { useValue } from 'tldraw'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { Button } from './ui/button'

export function TeachingControls() {
	const agent = useAgent()
	const state = useValue('lesson playback', () => agent.teaching.getState(), [agent])
	const readAloud = useValue('lesson narration', () => agent.teaching.getReadAloud(), [agent])
	const generating = useValue('lesson request active', () => agent.requests.isGenerating(), [agent])
	if (!state) return null
	const step = state.plan.steps[state.stepIndex]
	const playing = state.status === 'playing'
	const complete = state.status === 'complete'
	const ready = state.status === 'ready' || state.status === 'waiting'
	const nextLabel = state.stepIndex + 1 === state.plan.steps.length ? 'Finish lesson' : 'Next step'
	return (
		<section aria-label="Lesson playback" className="rounded-2xl border bg-card p-3 shadow-[var(--shadow-surface)]">
			<div className="flex items-start justify-between gap-2">
				<div className="min-w-0">
					<p className="text-sm font-medium">{state.plan.title}</p>
					<p className="mt-1 text-xs text-muted-foreground">{complete ? 'Lesson complete' : `Step ${state.stepIndex + 1} of ${state.plan.steps.length} · ${step.intent}`}</p>
				</div>
				<Button type="button" variant="ghost" size="icon-xs" aria-label="Close lesson" onClick={() => agent.teaching.stop()}><X /></Button>
			</div>
			{!complete && <>
				<p className="mt-2 text-xs text-muted-foreground" role="status" aria-live="polite">
					{state.error ?? (state.status === 'waiting' ? 'Answer in chat, or continue when you’re ready.'
						: state.status === 'queued' ? 'Preparing your lesson…'
						: playing ? (state.phase === 'board' ? 'Preparing the board…' : 'Explaining…')
						: state.status === 'paused' ? 'Paused — your place is saved.' : 'Continue when you’re ready.')}
				</p>
				<div className="mt-3 flex flex-wrap items-center gap-2">
					{playing ? <Button type="button" size="sm" onClick={() => agent.teaching.pause()}><Pause />Pause</Button>
						: <Button type="button" size="sm" disabled={generating} onClick={() => ready ? agent.teaching.next() : agent.teaching.resume()}>
							{ready ? <SkipForward /> : <Play />}{ready ? nextLabel : state.phase === 'board' ? 'Start step' : 'Resume'}
						</Button>}
					<Button type="button" variant="outline" size="sm" aria-pressed={readAloud} onClick={() => agent.teaching.setReadAloud(!readAloud)}>
						{readAloud ? <Volume2 /> : <VolumeX />}Read aloud
					</Button>
				</div>
			</>}
		</section>
	)
}
