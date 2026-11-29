import { FlashIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from 'cn'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { APPROACHES, DEFAULT_STUDY_PREFERENCES, DIAGRAM_STYLES, LEVELS, type StudyPreferences } from '../../shared/types/StudyPreferences'
import type { Appearance } from '../appearance'
import { getAgentModelDefinition, type AgentModelName } from '../../shared/models'
import { type ConnectionStatus } from './TutorOptions'
import { DevelopmentApiSetup, TutorConnection, TutorConnectionLoading, VoiceConnection, type TutorConnectionView } from './LocalConnections'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs'
import { OnboardingSplash } from './OnboardingSplash'
import { GradientASCII } from './GradientASCII'
import { Button, buttonVariants } from './ui/button'
import { Dialog, DialogTrigger, DialogContent, DialogDescription, DialogTitle } from './ui/dialog'
import { RadioGroup, RadioGroupItem } from './ui/radio-group'

import { useOnboardingPreview } from './OnboardingLoading'

import './study-setup.css'

interface TutorSetupProps {
	model: AgentModelName
	onUseModel(name: AgentModelName): void
	status?: ConnectionStatus
	onChange(status: ConnectionStatus): void
	checking: boolean
	failed: boolean
	refresh(): void
}

export default function OnboardingPreview(props: TutorSetupProps) {
	const enabled = useOnboardingPreview()
	return enabled ? <PreviewDialog {...props} /> : null
}

function PreviewDialog(props: TutorSetupProps) {
	const [open, setOpen] = useState(true)
	const [started, setStarted] = useState(false)
	const title = useRef<HTMLHeadingElement>(null)
	const changeOpen = (next: boolean) => {
		setOpen(next)
		if (!next) setStarted(false)
	}
	const close = () => changeOpen(false)
	return <Dialog open={open} onOpenChange={changeOpen}>
		<div className="app-ui fixed top-2 left-1/2 z-40 -translate-x-1/2">
			<DialogTrigger render={<Button type="button" size="sm" variant="secondary" />}>Preview onboarding</DialogTrigger>
		</div>
		{open && <DialogContent className="app-ui onboarding-screen" showCloseButton={false} initialFocus={title}>
			<div className="onboarding-content">
				{started
					? <StudyQuestions {...props} title={title} onFinish={close} onBack={() => setStarted(false)} />
					: <OnboardingSplash title={title} onStart={() => setStarted(true)} />}
			</div>
			<div className="onboarding-art" aria-hidden="true">
				<GradientASCII {...onboardingAtmosphere} />
			</div>
		</DialogContent>}
	</Dialog>
}

const onboardingAtmosphere = {
	shape: 'horizon',
	characters: ' .·•●',
	cellSize: 18,
	density: 0.8,
	glyphOpacity: 0.87,
	gradientOpacity: 0.9,
	glow: 0.9,
	depthOfField: 0.87,
	flicker: 0.49,
	softness: 0.84,
	scale: 1.55,
	flow: 1.35,
	speed: 1,
	grain: 0.11,
	variation: 14,
	scrambleRadius: 0.33,
	mouseInteraction: true,
	clickEffect: 'none',
	intro: true,
	lightMode: false,
	dpr: 1,
} as const

export function StudySetup({ appearance, onSave, onSkip }: {
	appearance: Appearance
	onSave(preferences: StudyPreferences): void
	onSkip(): void
}) {
	const [draft, setDraft] = useState(DEFAULT_STUDY_PREFERENCES)
	const title = useRef<HTMLHeadingElement>(null)
	return <DialogContent className="app-ui study-setup" initialFocus={title}>
		<div className="study-setup-layout">
			<form onSubmit={(event) => { event.preventDefault(); onSave(draft) }} className="study-setup-form">
				<div className="study-setup-intro"><DialogTitle tabIndex={-1} ref={title}>How do you like to learn?</DialogTitle>
					<DialogDescription>Choose how you’d like the tutor to explain new topics.</DialogDescription></div>
				<fieldset>
					<legend id="study-level">Learning level</legend>
					<RadioGroup aria-labelledby="study-level" name="level" className="study-choice-chips" value={draft.level} onValueChange={(level) => setDraft({ ...draft, level })}>
						{LEVELS.map(({ id, label }) => <label className="study-choice" key={id}>
						<RadioGroupItem value={id} aria-label={label} />
						<span>{label}</span>
					</label>)}</RadioGroup>
				</fieldset>
				<fieldset>
					<legend id="study-approach">Explanation style</legend>
					<RadioGroup aria-labelledby="study-approach" name="approach" className="study-approaches" value={draft.approach} onValueChange={(approach) => setDraft({ ...draft, approach })}>
						{APPROACHES.map(({ id, label, description }) => <label className="study-choice" key={id}>
							<RadioGroupItem value={id} aria-label={label} aria-describedby={`study-approach-${id}`} />
							<span><strong>{label}</strong><small id={`study-approach-${id}`}>{description}</small></span>
						</label>)}
						<label className="study-choice col-span-full"><RadioGroupItem value="flexible" aria-label="Adapt to the question" /> Adapt to the question</label>
					</RadioGroup>
				</fieldset>
				<fieldset>
					<legend id="study-diagrams">Diagram style</legend>
					<RadioGroup aria-labelledby="study-diagrams" name="diagram-style" className="study-choice-chips" value={draft.diagrams} onValueChange={(diagrams) => setDraft({ ...draft, diagrams })}>
						{DIAGRAM_STYLES.map(({ id, label }) => <label className="study-choice" key={id}>
						<RadioGroupItem value={id} aria-label={label} />
						<span>{label}</span>
					</label>)}</RadioGroup>
				</fieldset>
				<div className="study-setup-actions">
					<Button type="submit">Start studying</Button>
					<Button type="button" variant="outline" onClick={onSkip}>Use defaults</Button>
				</div>
			</form>
			<DiagramPreview draft={draft} appearance={appearance} />
		</div>
	</DialogContent>
}

function DiagramPreview({ draft, appearance }: { draft: StudyPreferences, appearance: Appearance }) {
	return <aside className="study-setup-preview" aria-label="Diagram preview">
	<div className="study-preview-title">Diagram preview</div>
	<div className="study-preview-page" data-diagrams={draft.diagrams} data-appearance={appearance}>
			<h2>Series circuit</h2>
			<div className="study-circuit" aria-hidden="true">
				<span className="study-circuit-wire" />
				<span className="study-circuit-battery"><i /><i /></span><span className="study-circuit-label battery">Battery</span>
				<span className="study-circuit-switch"><i /><i /></span><span className="study-circuit-label switch">Switch</span>
			<span className="study-circuit-bulb"><HugeiconsIcon icon={FlashIcon} strokeWidth={2} size={19} /></span><span className="study-circuit-label bulb">Bulb</span>
			</div>
			<p>{draft.approach === 'guided' ? 'What changes when the switch opens?' : draft.approach === 'examples' ? 'Think of a flashlight. Its switch completes the circuit.' : 'Trace the path from the battery to the bulb.'}</p>
		</div>
</aside>
}

const questions = [
	{ key: 'level', title: 'What level should we start at?', options: LEVELS },
	{ key: 'approach', title: 'How do you like to learn?', options: [...APPROACHES, { id: 'flexible', label: 'Adapt to the question' }] },
] as const

function StudyQuestions({ onFinish, onBack, title, ...tutor }: TutorSetupProps & {
	onFinish(): void; onBack(): void; title: RefObject<HTMLHeadingElement | null>
}) {
	const [step, setStep] = useState(0)
	const [draft, setDraft] = useState(DEFAULT_STUDY_PREFERENCES)
	const question = questions[step]
	const connection = step >= questions.length
	const last = step === questions.length + 1
	useEffect(() => { title.current?.focus() }, [step, title])

	return <div className="onboarding-page">
		<header className="onboarding-navigation">
			<span className="onboarding-wordmark">Socratica</span>
			<Button variant="ghost" onClick={onFinish}>Skip setup</Button>
		</header>
		<div className="onboarding-form">
			<div className="onboarding-question" key={last ? 'voice' : connection ? 'tutor' : question.key}>
				<p className="onboarding-progress">Step {step + 1} of {questions.length + 2}</p>
				<DialogTitle id="onboarding-question-title" tabIndex={-1} ref={title}>{last ? 'Set up voice' : connection ? 'Connect your tutor' : question.title}</DialogTitle>
				{connection ? <OnboardingConnection {...tutor} voice={last} /> : <fieldset className="onboarding-options" aria-labelledby="onboarding-question-title">
					{question.options.map(option => {
						const checked = draft[question.key] === option.id
						const variant = checked ? 'secondary' : 'outline'
						return <label key={option.id} data-button-variant={variant} className={cn(buttonVariants({ variant, size: 'sm' }), 'onboarding-choice')}>
							<input className="sr-only" type="radio" name={question.key} value={option.id} checked={checked}
								onChange={() => setDraft(previous => ({ ...previous, [question.key]: option.id }))} />
							{option.label}
						</label>
					})}
				</fieldset>}
				<div className="onboarding-actions">
					<Button variant="ghost" onClick={() => step ? setStep(step - 1) : onBack()}>Back</Button>
					<Button onClick={() => last ? onFinish() : setStep(step + 1)}>{last ? 'Open my notebook' : 'Continue'}</Button>
				</div>
			</div>
		</div>
	</div>
}

const connectionChoices = [
	{ id: 'codex', label: 'Codex CLI' },
	{ id: 'claude-code', label: 'Claude Code CLI' },
	{ id: 'tutor-api', label: 'API key' },
] as const

function OnboardingConnection({ model, status, onUseModel, onChange, checking, failed, refresh, voice }: TutorSetupProps & { voice: boolean }) {
	const provider = getAgentModelDefinition(model).provider
	const [view, setView] = useState<TutorConnectionView>(provider === 'codex' || provider === 'claude-code' ? provider : 'tutor-api')
	const cliLabel = connectionChoices.find(choice => choice.id === view && choice.id !== 'tutor-api')?.label
	const loadingTutor = checking && !voice && (cliLabel || !status)
	const content = import.meta.env.MODE !== 'desktop'
		? voice ? <DevelopmentApiSetup voice /> : <WebSetupGuide view={view} />
		: <>
			{failed && <div className="flex items-center gap-2">
				<p role="alert">Couldn’t check local connections.</p>
				<Button variant="outline" onClick={refresh}>Retry</Button>
			</div>}
			{loadingTutor && <TutorConnectionLoading message={cliLabel ? `Looking for ${cliLabel}…` : 'Checking local connections…'} />}
			{voice && checking && !status && <p role="status">Checking local connections…</p>}
			{status && !loadingTutor && (voice ? <VoiceConnection settings={status} onChange={onChange} />
				: <TutorConnection view={view} settings={status} model={model} onChange={onChange}
					onUseModel={onUseModel} checking={checking} refresh={refresh} selectCodexOnSignIn={false} enableApiSelection />)}
		</>
	if (voice) return content
	return <Tabs className="onboarding-tutor-tabs" value={view} onValueChange={setView}>
		<TabsList aria-label="Tutor connection">
			{connectionChoices.map(choice => <TabsTrigger value={choice.id} key={choice.id}>{choice.label}</TabsTrigger>)}
		</TabsList>
		<TabsContent key={view} value={view}>{content}</TabsContent>
	</Tabs>
}

function WebSetupGuide({ view }: { view: TutorConnectionView }) {
	if (view !== 'tutor-api') return <p className="text-sm text-muted-foreground">
		Open Socratica’s desktop preview to connect {view === 'codex' ? 'Codex CLI' : 'Claude Code CLI'} on this Mac.
	</p>
	return <DevelopmentApiSetup />
}
