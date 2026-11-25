import { ArrowLeft, Zap } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { APPROACHES, DEFAULT_STUDY_PREFERENCES, DIAGRAM_STYLES, LEVELS, type StudyPreferences } from '../../shared/types/StudyPreferences'

export function StudySetup({ initial, editing, onSave, onSkip }: {
	initial: StudyPreferences | null; editing: boolean
	onSave(preferences: StudyPreferences): void; onSkip(): void
}) {
	const [draft, setDraft] = useState(initial ?? DEFAULT_STUDY_PREFERENCES)
	const title = useRef<HTMLHeadingElement>(null)
	useEffect(() => title.current?.focus({ preventScroll: true }), [])
	return <main className="app-ui study-setup">
		<header className="library-top"><div className="library-inner">
			{editing ? <button type="button" className="study-back" onClick={onSkip}><ArrowLeft size={16} /> Library</button>
				: <span className="study-settings-title">Socratica</span>}
		</div></header>
		<div className="library-inner study-setup-layout">
			<form onSubmit={(event) => { event.preventDefault(); onSave(draft) }} className="study-setup-form">
				<div className="study-setup-intro"><h1 tabIndex={-1} ref={title}>{editing ? 'Study settings' : 'Set up Socratica'}</h1>
					<p>{editing ? 'These choices apply to new explanations and diagrams.' : 'Choose defaults for explanations and diagrams. You can change them later in Study settings.'}</p></div>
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
					<button type="submit" className="library-primary">{editing ? 'Save settings' : 'Open library'}</button>
					{!editing && <button type="button" className="study-use-default" onClick={onSkip}>Use defaults</button>}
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
	</main>
}
