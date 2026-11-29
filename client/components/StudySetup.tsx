import { FlashIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { APPROACHES, DEFAULT_STUDY_PREFERENCES, DIAGRAM_STYLES, LEVELS, type StudyPreferences } from '../../shared/types/StudyPreferences'
import { readAppearance, type Appearance } from '../appearance'
import { OnboardingSplash } from './OnboardingSplash'
import { Button } from './ui/button'
import { Dialog, DialogTrigger, DialogContent, DialogDescription, DialogTitle } from './ui/dialog'
import { RadioGroup, RadioGroupItem } from './ui/radio-group'

import './study-setup.css'

function subscribeToPreviewFlag(listener: () => void) {
	window.addEventListener('hashchange', listener)
	return () => window.removeEventListener('hashchange', listener)
}

export default function OnboardingPreview() {
	const enabled = useSyncExternalStore(subscribeToPreviewFlag, () => window.location.hash === '#onboarding')
	return enabled ? <PreviewDialog /> : null
}

function PreviewDialog() {
	const [open, setOpen] = useState(true)
	const [started, setStarted] = useState(false)
	const changeOpen = (next: boolean) => {
		setOpen(next)
		if (!next) setStarted(false)
	}
	const close = () => changeOpen(false)
	return <Dialog open={open} onOpenChange={changeOpen}>
		<div className="app-ui fixed top-2 left-1/2 z-40 -translate-x-1/2">
			<DialogTrigger render={<Button type="button" size="sm" variant="secondary" />}>Preview onboarding</DialogTrigger>
		</div>
		{open && !started && <OnboardingSplash onStart={() => setStarted(true)} />}
		{open && started && <StudyQuestions onFinish={close} onBack={() => setStarted(false)} />}
	</Dialog>
}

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
	{ key: 'diagrams', title: 'How should diagrams look?', options: DIAGRAM_STYLES },
] as const

function StudyQuestions({ onFinish, onBack }: { onFinish(): void, onBack(): void }) {
	const [step, setStep] = useState(0)
	const [draft, setDraft] = useState(DEFAULT_STUDY_PREFERENCES)
	const title = useRef<HTMLHeadingElement>(null)
	const question = questions[step]
	const last = step === questions.length - 1
	useEffect(() => { title.current?.focus() }, [step])

	return <DialogContent className="app-ui onboarding-screen onboarding-questions" showCloseButton={false} initialFocus={title}>
		<div className="onboarding-page">
			<header className="onboarding-navigation">
				<Button variant="ghost" onClick={() => step ? setStep(step - 1) : onBack()}>Back</Button>
				<Button variant="ghost" onClick={onFinish}>Skip setup</Button>
			</header>
			<form className="onboarding-form" onSubmit={(event) => {
				event.preventDefault()
				if (last) onFinish()
				else setStep(step + 1)
			}}>
				<div className="onboarding-question" key={question.key}>
					<p className="onboarding-progress">Step {step + 1} of {questions.length}</p>
					<DialogTitle id="onboarding-question-title" tabIndex={-1} ref={title}>{question.title}</DialogTitle>
					<div className="onboarding-options" role="radiogroup" aria-labelledby="onboarding-question-title">
						{question.options.map(option => <label key={option.id}>
							<input type="radio" name={question.key} value={option.id} checked={draft[question.key] === option.id}
								onChange={() => setDraft({ ...draft, [question.key]: option.id })} />
							{option.label}
						</label>)}
					</div>
					{last && <DiagramPreview draft={draft} appearance={readAppearance()} />}
				</div>
				<div className="onboarding-next"><Button type="submit">{last ? 'Open my notebook' : 'Continue'}</Button></div>
			</form>
		</div>
	</DialogContent>
}
