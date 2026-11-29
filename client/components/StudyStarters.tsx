import { Button } from './ui/button'
import { ArrowUpRight01Icon, FunctionIcon, LightbulbIcon, WorkflowIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useState } from 'react'
import { useValue } from 'tldraw'
import { useAgent } from '../agent/TldrawAgentAppProvider'

const starters = [
	{ kind: 'solve', label: 'Work through an equation', icon: FunctionIcon, prompt: 'Teach me how to solve 2x + 3 = 11. Show one step at a time and ask me a question.' },
	{ kind: 'draw', label: 'Draw a circuit', icon: WorkflowIcon, prompt: 'Draw a simple circuit with a battery, switch, and bulb. Show what changes when the switch opens.' },
	{ kind: 'explore', label: 'Compare sine and cosine', icon: LightbulbIcon, prompt: 'Show sine and cosine together on a live graph. Explain where their peaks and zeros line up.' },
] as const

export function StudyStarters({ onChoose }: { onChoose(text: string): void }) {
	const agent = useAgent()
	const [dismissed, setDismissed] = useState(false)
	const hasStarted = useValue('board has study activity', () =>
		agent.editor.getCurrentPageShapeIds().size > 0
		|| agent.chat.getHistory().some((item) => item.type === 'prompt' && item.promptSource === 'user'), [agent])
	if (dismissed || hasStarted) return null
	return <section className="app-ui study-starters" aria-label="Try a first question">
		<h1>Start with a question</h1>
		<p>Ask your tutor or draw on the board.</p>
		<div className="study-starter-list">
			{starters.map(({ kind, label, icon, prompt }) => <Button variant="outline" key={kind} type="button" data-starter={kind}
				onClick={() => { setDismissed(true); onChoose(prompt) }}>
				<span className="study-starter-icon"><HugeiconsIcon icon={icon} strokeWidth={2} aria-hidden="true" /></span>
				<span>{label}</span>
				<HugeiconsIcon icon={ArrowUpRight01Icon} strokeWidth={2} className="study-starter-arrow" aria-hidden="true" />
			</Button>)}
		</div>
		<Button variant="link" size="sm" type="button" className="start-blank" onClick={() => { setDismissed(true); agent.editor.focus() }}>Hide examples</Button>
	</section>
}
