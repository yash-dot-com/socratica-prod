import { ArrowUpRight, Lightbulb, Sigma, Workflow } from 'lucide-react'
import { useState } from 'react'
import { useValue } from 'tldraw'
import { useAgent } from '../agent/TldrawAgentAppProvider'

const starters = [
	{ kind: 'solve', label: 'Work through an equation', icon: Sigma, prompt: 'Teach me how to solve 2x + 3 = 11. Show one step at a time and ask me a question.' },
	{ kind: 'draw', label: 'Draw a circuit', icon: Workflow, prompt: 'Draw a simple circuit with a battery, switch, and bulb. Show what changes when the switch opens.' },
	{ kind: 'explore', label: 'Compare sine and cosine', icon: Lightbulb, prompt: 'Show sine and cosine together on a live graph. Explain where their peaks and zeros line up.' },
] as const

export function StudyStarters({ onChoose }: { onChoose(text: string): void }) {
	const agent = useAgent()
	const [dismissed, setDismissed] = useState(false)
	const hasStarted = useValue('board has study activity', () =>
		agent.editor.getCurrentPageShapeIds().size > 0
		|| agent.chat.getHistory().some((item) => item.type === 'prompt' && item.promptSource === 'user'), [agent])
	if (dismissed || hasStarted) return null
	return <section className="app-ui study-starters" aria-label="Try a first question">
		<h1>Blank board</h1>
		<div className="study-starter-list">
			{starters.map(({ kind, label, icon: Icon, prompt }) => <button key={kind} type="button" data-starter={kind}
				onClick={() => { setDismissed(true); onChoose(prompt) }}>
				<span className="study-starter-icon"><Icon aria-hidden="true" /></span>
				<span>{label}</span>
				<ArrowUpRight className="study-starter-arrow" aria-hidden="true" />
			</button>)}
		</div>
		<button type="button" className="start-blank" onClick={() => { setDismissed(true); agent.editor.focus() }}>Hide examples</button>
	</section>
}
