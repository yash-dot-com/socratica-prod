import { LoaderCircleIcon, Mic01Icon, MicOff01Icon, StopIcon, VolumeHighIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Toolbar } from '@base-ui/react/toolbar'
import { useValue } from 'tldraw'
import { VOICE_LANGUAGES, type VoiceLanguage } from '../../shared/types/Voice'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { Button } from './ui/button'
import { ComposerChoiceMark } from './ComposerMenu'

export function VoiceStatus({ countingDown, onEditQuestion }: { countingDown?: boolean; onEditQuestion?(text: string): void }) {
	const agent = useAgent()
	const state = useValue('composer voice activity', () => agent.voice.getState(), [agent])
	const lesson = useValue('composer lesson activity', () => agent.teaching.getState(), [agent])
	const draft = useValue('composer preparation activity', () => agent.teaching.getDraft(), [agent])
	const reviewing = useValue('voice board review', () => agent.requests.isReviewingBoard(), [agent])
	const replyInConversation = useValue('reply in the conversation', () =>
		agent.requests.isGenerating()
		&& agent.chat.getHistory().some(item => item.type === 'prompt' && item.promptSource !== 'self'), [agent])
	const showActivity = state.active && (state.muted || !replyInConversation || (state.phase !== 'thinking' && state.phase !== 'queued'))
	const slowQuestion = state.question?.slow && state.question.status !== 'answered'
	if (!showActivity && !slowQuestion && !state.error) return null
	const text = state.muted ? 'Microphone muted'
		: countingDown ? 'Tap the prompt to edit before it sends.'
		: state.phase === 'connecting' ? 'Connecting voice…'
		: state.phase === 'hearing' ? 'Listening to you…'
		: state.phase === 'queued' ? 'Got your question'
		: state.phase === 'thinking' ? (reviewing ? 'Reviewing…' : draft?.status === 'preparing' ? 'Preparing your lesson…'
			: lesson?.status === 'playing' && lesson.phase === 'narration' ? 'Getting the explanation ready…' : 'Preparing a reply…')
		: state.phase === 'speaking' ? (lesson?.status === 'paused' ? 'Answering your question' : 'Speaking. You can interrupt.')
		: lesson?.status === 'playing' && lesson.phase === 'board' ? 'Drawing the next step…'
		: 'Listening. Ask a question anytime.'
	const working = state.phase === 'connecting' || state.phase === 'thinking' || state.phase === 'queued'
		|| lesson?.status === 'playing' && lesson.phase === 'board'
	return <div className="composer-voice-status" data-phase={state.muted ? 'muted' : state.phase}>
		{showActivity && <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground" role="status" aria-live="polite">
			{working && !state.muted ? <HugeiconsIcon icon={LoaderCircleIcon} strokeWidth={2} className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none" />
				: state.phase === 'speaking' ? <HugeiconsIcon icon={VolumeHighIcon} strokeWidth={2} className="size-3.5 shrink-0 text-primary" />
				: <span className={`size-1.5 shrink-0 rounded-full ${state.muted ? 'bg-muted-foreground' : 'bg-primary'}`} />}
			<span className="truncate">{text}</span>
		</div>}
		{slowQuestion && <div className="mt-2 text-xs leading-5 text-muted-foreground" role="status">This is taking longer. Your lesson work is saved.<Button type="button" variant="outline" size="xs" className="ml-2" onClick={() => agent.voice.retryQuestion()}>Retry question</Button></div>}
		{state.error && <div className="mt-2 text-xs leading-5 text-destructive" role="alert">{state.error}{state.active && state.question?.status === 'failed' && <Button type="button" size="xs" variant="outline" className="ml-2" onClick={() => agent.voice.retryQuestion()}>Retry question</Button>}{state.question?.status === 'failed' && onEditQuestion && <Button type="button" size="xs" variant="outline" onClick={() => onEditQuestion(state.question!.text)}>Edit question</Button>}</div>}
	</div>
}

export function VoiceControls({ primary = true, onBeforeStart, onPreserveDraft }: {
	typing?: boolean; onToggleTyping?(): void; primary?: boolean; onBeforeStart?(): boolean; onPreserveDraft?(): void
} = {}) {
	const agent = useAgent()
	const state = useValue('composer microphone controls', () => {
		const { active, muted, phase } = agent.voice.getState()
		return { active, muted, connecting: phase === 'connecting' }
	}, [agent])
	return <div className="composer-talk">
		{state.active ? <>
			<Button type="button" variant={state.muted ? 'secondary' : 'outline'} size="icon-lg" disabled={state.connecting}
				aria-label={state.muted ? 'Unmute microphone' : 'Mute microphone'} title={state.muted ? 'Unmute microphone' : 'Mute microphone'}
				onClick={() => { if (!state.muted) onPreserveDraft?.(); void agent.voice.toggleMute() }}>{state.muted ? <HugeiconsIcon icon={MicOff01Icon} strokeWidth={2} /> : <HugeiconsIcon icon={Mic01Icon} strokeWidth={2} />}</Button>
			<Button type="button" variant="outline" size="lg" aria-label="End voice session" onClick={() => { onPreserveDraft?.(); agent.voice.stop() }}><HugeiconsIcon icon={StopIcon} strokeWidth={2} /><span className="composer-talk-label">End</span></Button>
		</> : <Button type="button" variant={primary ? 'secondary' : 'outline'} size="lg" aria-label="Talk" onClick={() => {
			if (onBeforeStart?.() !== false) void agent.voice.start()
		}}><HugeiconsIcon icon={Mic01Icon} strokeWidth={2} /><span className="composer-talk-label">Talk</span></Button>}
	</div>
}

export function SpokenLanguage({ onSelect }: { onSelect?(): void } = {}) {
	const agent = useAgent()
	const voice = useValue('spoken language', () => agent.voice.getState(), [agent])
	return <>
		{voice.active && <p className="composer-menu-note">End the voice session to change its language.</p>}
		<Toolbar.Root orientation="vertical" aria-label="Spoken language" className="composer-options spoken-language-options">
			{(Object.keys(VOICE_LANGUAGES) as VoiceLanguage[]).map(code => <Toolbar.Button key={code} disabled={voice.active}
				render={<Button type="button" variant="ghost" className="composer-option" />}
				aria-pressed={voice.language === code} onClick={() => { agent.voice.setLanguage(code); onSelect?.() }}>
				<span className="composer-option-label">{VOICE_LANGUAGES[code]}</span>
				<ComposerChoiceMark />
			</Toolbar.Button>)}
		</Toolbar.Root>
	</>
}
