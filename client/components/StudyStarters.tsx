import { ArrowUpRight, Lightbulb, Sigma, Workflow } from 'lucide-react'
import { useState } from 'react'
import { useValue } from 'tldraw'
import { useAgent } from '../agent/TldrawAgentAppProvider'

const starters = [
	{ kind: 'solve', label: 'Solve it', example: 'An equation', icon: Sigma, prompt: 'Teach me how to solve 2x + 3 = 11. Show one step at a time and ask me a question.' },
	{ kind: 'draw', label: 'Draw it', example: 'A circuit', icon: Workflow, prompt: 'Draw a simple circuit with a battery, switch, and bulb. Show what changes when the switch opens.' },
	{ kind: 'explore', label: 'Explore it', example: 'Why the sky is blue', icon: Lightbulb, prompt: 'Why is the sky blue? Show me with a simple drawing.' },
] as const

export function StudyStarters({ onChoose }: { onChoose(text: string): void }) {
	const agent = useAgent()
	const [dismissed, setDismissed] = useState(false)
	const hasStarted = useValue('board has study activity', () =>
		agent.editor.getCurrentPageShapeIds().size > 0
		|| agent.chat.getHistory().some((item) => item.type === 'prompt' && item.promptSource === 'user'), [agent])
	if (dismissed || hasStarted) return null
	return <section className="app-ui study-starters" aria-label="Try a first question">
		<h1>What are you curious about?</h1>
		<div className="study-starter-list">
			{starters.map(({ kind, label, example, icon: Icon, prompt }) => <button key={kind} type="button" data-starter={kind}
				onClick={() => { setDismissed(true); onChoose(prompt) }}>
				<span className="study-starter-icon"><Icon aria-hidden="true" /></span>
				<span><strong>{label}</strong><small>{example}</small></span>
				<ArrowUpRight className="study-starter-arrow" aria-hidden="true" />
			</button>)}
		</div>
		<button type="button" className="start-blank" onClick={() => { setDismissed(true); agent.editor.focus() }}>Start with a blank board</button>
	</section>
}
