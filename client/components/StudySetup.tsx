import { Zap } from 'lucide-react'
import { useRef, useState } from 'react'
import { APPROACHES, DEFAULT_STUDY_PREFERENCES, DIAGRAM_STYLES, LEVELS, type StudyPreferences } from '../../shared/types/StudyPreferences'
import { DialogContent, DialogDescription, DialogTitle } from './ui/dialog'

export function StudySetup({ initial, editing, onSave, onSkip }: {
	initial: StudyPreferences | null; editing: boolean
	onSave(preferences: StudyPreferences): void; onSkip(): void
}) {
	const [draft, setDraft] = useState(initial ?? DEFAULT_STUDY_PREFERENCES)
	const title = useRef<HTMLHeadingElement>(null)
	return <DialogContent className="app-ui study-setup"
		onOpenAutoFocus={(event) => { event.preventDefault(); title.current?.focus({ preventScroll: true }) }}
		onCloseAutoFocus={(event) => {
			event.preventDefault()
			document.querySelector<HTMLElement>(editing ? '.workspace-study-settings, .library-settings' : '.workspace-notebook')?.focus({ preventScroll: true })
		}}>
		<div className="study-setup-layout">
			<form onSubmit={(event) => { event.preventDefault(); onSave(draft) }} className="study-setup-form">
				<div className="study-setup-intro"><DialogTitle tabIndex={-1} ref={title}>{editing ? 'Study settings' : 'How do you like to learn?'}</DialogTitle>
					<DialogDescription>{editing ? 'These choices apply to new explanations and diagrams.' : 'Choose how Socratica explains ideas. You can change this anytime.'}</DialogDescription></div>
				<fieldset>
					<legend>Learning level</legend>
					<div className="study-choice-chips">{LEVELS.map(({ id, label }) => <label className="study-choice" key={id}>
						<input type="radio" name="level" value={id} checked={draft.level === id} onChange={() => setDraft({ ...draft, level: id })} />
						<span>{label}</span>
					</label>)}</div>
				</fieldset>
				<fieldset>
					<legend>Explanation style</legend>
					<div className="study-approaches">{APPROACHES.map(({ id, label, description }) => <label className="study-choice" key={id}>
							<input type="radio" name="approach" value={id} checked={draft.approach === id} onChange={() => setDraft({ ...draft, approach: id })} />
							<span><strong>{label}</strong><small>{description}</small></span>
						</label>)}</div>
					<label className="study-default-choice"><input type="radio" name="approach" value="flexible" checked={draft.approach === 'flexible'} onChange={() => setDraft({ ...draft, approach: 'flexible' })} /> Adapt to the question</label>
				</fieldset>
				<fieldset>
					<legend>Diagram style</legend>
					<div className="study-choice-chips">{DIAGRAM_STYLES.map(({ id, label }) => <label className="study-choice" key={id}>
						<input type="radio" name="diagram-style" value={id} checked={draft.diagrams === id} onChange={() => setDraft({ ...draft, diagrams: id })} />
						<span>{label}</span>
					</label>)}</div>
				</fieldset>
				<div className="study-setup-actions">
					<button type="submit" className="library-primary">{editing ? 'Save settings' : 'Start studying'}</button>
					<button type="button" className="study-use-default" onClick={onSkip}>{editing ? 'Cancel' : 'Use defaults'}</button>
				</div>
			</form>
			<aside className="study-setup-preview" aria-label="Diagram preview">
				<div className="study-preview-title">Diagram preview</div>
					<div className="study-preview-page" data-diagrams={draft.diagrams}>
						<h2>Series circuit</h2>
						<div className="study-circuit" aria-hidden="true">
							<span className="study-circuit-wire" />
							<span className="study-circuit-battery"><i /><i /></span><span className="study-circuit-label battery">Battery</span>
							<span className="study-circuit-switch"><i /><i /></span><span className="study-circuit-label switch">Switch</span>
							<span className="study-circuit-bulb"><Zap size={19} /></span><span className="study-circuit-label bulb">Bulb</span>
						</div>
						<p>{draft.approach === 'guided' ? 'What changes when the switch opens?' : draft.approach === 'examples' ? 'Think of a flashlight. Its switch completes the circuit.' : 'Trace the path from the battery to the bulb.'}</p>
					</div>
			</aside>
		</div>
	</DialogContent>
}
