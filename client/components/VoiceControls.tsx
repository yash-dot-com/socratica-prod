import { LoaderCircle, Mic, MicOff, Square, Volume2 } from 'lucide-react'
import { useValue } from 'tldraw'
import { VOICE_LANGUAGES, isVoiceLanguage } from '../../shared/types/Voice'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { Button } from './ui/button'
import { DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator } from './ui/dropdown-menu'

export function VoiceStatus({ onEditQuestion }: { onEditQuestion?(text: string): void }) {
	const agent = useAgent()
	const state = useValue('composer voice activity', () => agent.voice.getState(), [agent])
	const lesson = useValue('composer lesson activity', () => agent.teaching.getState(), [agent])
	const draft = useValue('composer preparation activity', () => agent.teaching.getDraft(), [agent])
	if (!state.active && !state.error) return null
	const text = state.muted ? 'Microphone muted'
		: state.phase === 'connecting' ? 'Connecting voice…'
		: state.phase === 'hearing' ? 'Listening to you…'
		: state.phase === 'queued' ? 'Got your question'
		: state.phase === 'thinking' ? (draft?.status === 'preparing' ? 'Preparing your lesson…'
			: lesson?.status === 'playing' && lesson.phase === 'narration' ? 'Getting the explanation ready…' : 'Thinking…')
		: state.phase === 'speaking' ? (lesson?.status === 'paused' ? 'Answering your question' : 'Speaking. You can interrupt.')
		: lesson?.status === 'playing' && lesson.phase === 'board' ? 'Drawing the next step…'
		: 'Listening. Ask a question anytime.'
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

export function VoiceControls({ primary = true, onBeforeStart }: { typing?: boolean; onToggleTyping?(): void; primary?: boolean; onBeforeStart?(): boolean } = {}) {
	const agent = useAgent()
	const state = useValue('composer microphone controls', () => {
		const { active, muted, phase } = agent.voice.getState()
		return { active, muted, connecting: phase === 'connecting' }
	}, [agent])
	return <div className="composer-talk">
		{state.active ? <>
			<Button type="button" variant={state.muted ? 'secondary' : 'outline'} size="icon-lg" disabled={state.connecting}
				aria-label={state.muted ? 'Unmute microphone' : 'Mute microphone'} title={state.muted ? 'Unmute microphone' : 'Mute microphone'}
				onClick={() => void agent.voice.toggleMute()}>{state.muted ? <MicOff /> : <Mic />}</Button>
			<Button type="button" variant="ghost" size="lg" onClick={() => agent.voice.stop()}><Square />End</Button>
		</> : <Button type="button" variant={primary ? 'secondary' : 'outline'} size="lg" onClick={() => {
			if (onBeforeStart?.() !== false) void agent.voice.start()
		}}><Mic />Talk</Button>}
	</div>
}

export function VoiceLanguageChoices() {
	const agent = useAgent()
	const state = useValue('composer language preferences', () => agent.voice.getState(), [agent])
	return <>
		<DropdownMenuRadioGroup value={state.language} onValueChange={(value) => { if (isVoiceLanguage(value)) agent.voice.setLanguage(value) }}>
			{Object.entries(VOICE_LANGUAGES).map(([code, name]) => <DropdownMenuRadioItem key={code} value={code} disabled={state.active}>{name}</DropdownMenuRadioItem>)}
		</DropdownMenuRadioGroup>
		{state.active && <><DropdownMenuSeparator /><p className="px-2 py-2 text-xs text-muted-foreground">End your voice session to change language.</p></>}
	</>
}
