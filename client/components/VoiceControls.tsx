import { LoaderCircle, Mic, MicOff, Settings2, Square, Volume2 } from 'lucide-react'
import { useValue } from 'tldraw'
import { VOICE_LANGUAGES, isVoiceLanguage } from '../../shared/types/Voice'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { Button } from './ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown-menu'

export function VoiceStatus({ onEditQuestion }: { onEditQuestion?(text: string): void }) {
	const agent = useAgent()
	const state = useValue('composer voice activity', () => agent.voice.getState(), [agent])
	const lesson = useValue('composer lesson activity', () => agent.teaching.getState(), [agent])
	const draft = useValue('composer preparation activity', () => agent.teaching.getDraft(), [agent])
	if (!state.active && !state.error) return null
	const text = state.muted ? 'Microphone muted'
		: state.phase === 'connecting' ? 'Connecting voice…'
		: state.phase === 'hearing' ? 'Listening to you…'
		: state.phase === 'queued' ? 'Question received · waiting for the teacher…'
		: state.phase === 'thinking' ? (draft?.status === 'preparing' ? 'Preparing your lesson…'
			: lesson?.status === 'playing' && lesson.phase === 'narration' ? 'Getting the explanation ready…' : 'Thinking…')
		: state.phase === 'speaking' ? (lesson?.status === 'paused' ? 'Answering you · lesson paused' : 'Explaining · you can interrupt')
		: lesson?.status === 'playing' && lesson.phase === 'board' ? 'Drawing the next step…'
		: lesson?.status === 'waiting' ? 'Your turn · say your answer'
		: 'Listening · ask a question'
	const working = state.phase === 'connecting' || state.phase === 'thinking' || state.phase === 'queued'
		|| lesson?.status === 'playing' && lesson.phase === 'board'
	return <div className="composer-voice-status" data-phase={state.muted ? 'muted' : state.phase}>
		{state.active && <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground" role="status" aria-live="polite">
			{working && !state.muted ? <LoaderCircle className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none" />
				: state.phase === 'speaking' ? <Volume2 className="size-3.5 shrink-0 text-primary" />
				: <span className={`size-1.5 shrink-0 rounded-full ${state.muted ? 'bg-muted-foreground' : 'bg-primary'}`} />}
			<span className="truncate">{text}</span>
		</div>}
		{state.partial && <p className="mt-2 line-clamp-2 text-sm leading-5" aria-live="off">{state.partial}</p>}
		{state.question?.slow && state.question.status !== 'answered' && <div className="mt-2 text-xs leading-5 text-muted-foreground" role="status">This is taking longer. Your lesson work is saved.<Button type="button" variant="outline" size="xs" className="ml-2" onClick={() => agent.voice.retryQuestion()}>Retry question</Button></div>}
		{state.error && <div className="mt-2 text-xs leading-5 text-destructive" role="alert">{state.error}{state.active && state.question?.status === 'failed' && <Button type="button" size="xs" variant="outline" className="ml-2" onClick={() => agent.voice.retryQuestion()}>Retry question</Button>}{state.question?.status === 'failed' && onEditQuestion && <Button type="button" size="xs" variant="ghost" onClick={() => onEditQuestion(state.question!.text)}>Edit question</Button>}</div>}
		{!state.partial && state.question?.status === 'queued' && <p className="mt-2 line-clamp-2 text-sm">{state.question.text}</p>}
	</div>
}

/** Compact controls rendered inside the existing composer toolbar. */
export function VoiceControls({ primary = true }: { typing: boolean; onToggleTyping(): void; primary?: boolean }) {
	const agent = useAgent()
	const state = useValue('composer voice controls', () => agent.voice.getState(), [agent])
	return <div className="flex shrink-0 items-center gap-1">
		{state.active ? <>
			<Button type="button" variant={state.muted ? 'default' : 'outline'} size="icon" disabled={state.phase === 'connecting'}
				aria-label={state.muted ? 'Unmute microphone' : 'Mute microphone'} title={state.muted ? 'Unmute microphone' : 'Mute microphone'}
				aria-pressed={state.muted} onClick={() => void agent.voice.toggleMute()}>{state.muted ? <MicOff /> : <Mic />}</Button>
			<Button type="button" variant="ghost" size="icon" aria-label="End hands-free" title="End hands-free" onClick={() => agent.voice.stop()}><Square /></Button>
		</> : <Button type="button" variant={primary ? 'default' : 'outline'} size="icon" aria-label={state.error ? 'Reconnect voice' : 'Start hands-free'} title={state.error ? 'Reconnect voice' : 'Start hands-free'} onClick={() => void agent.voice.start()}><Mic /></Button>}
		<DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon-sm" aria-label="Voice settings" title="Voice settings"><Settings2 /></Button></DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="app-ui max-h-80 overflow-y-auto">
				<DropdownMenuLabel>Spoken language</DropdownMenuLabel>
				<DropdownMenuRadioGroup value={state.language} onValueChange={(value) => { if (isVoiceLanguage(value)) agent.voice.setLanguage(value) }}>
					{Object.entries(VOICE_LANGUAGES).map(([code, name]) => <DropdownMenuRadioItem key={code} value={code} disabled={state.active}>{name}</DropdownMenuRadioItem>)}
				</DropdownMenuRadioGroup>
				{state.active && <><DropdownMenuSeparator /><p className="max-w-52 px-3 py-2 text-xs text-muted-foreground">End voice to change language. Your lesson stays saved.</p></>}
			</DropdownMenuContent>
		</DropdownMenu>
	</div>
}
