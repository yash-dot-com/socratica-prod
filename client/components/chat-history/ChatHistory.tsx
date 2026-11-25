import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, Mic } from 'lucide-react'
import { useValue } from 'tldraw'
import { TldrawAgent } from '../../agent/TldrawAgent'
import { ChatHistorySection, getAgentHistorySections } from './ChatHistorySection'
import { Button } from '../ui/button'

/*
Chat history is stored as a list of history items.

Within the UI, we split this list of items into sections.
Each section contains a user prompt item, and all the agent's actions that follow it.

Each section is rendered as a separate component.
The model's actions are grouped together into collapsible groups if appropriate.


Here's an example of how the UI might look:

- Chat history
	- Section
		- Prompt
		- Action group
			- Action
			- Action
		- Action group
			- Action
	- Section
		- Prompt
		- Action group
			- Action

*/

const examples = [
	{ label: 'Work through an equation', prompt: 'Teach me how to solve 2x + 3 = 11. Show one step at a time and ask me a question.' },
	{ label: 'Draw how something works', prompt: 'Draw a simple circuit with a battery, switch, and bulb. Show what changes when the switch opens.' },
]

export function ChatHistory({ agent, onExample }: { agent: TldrawAgent; onExample?(text: string): void }) {
	const historyItems = useValue('chatHistory', () => agent.chat.getHistory(), [agent])
	const sections = useMemo(() => getAgentHistorySections(historyItems), [historyItems])
	const voiceActive = useValue('quick start microphone', () => agent.voice.getState().active, [agent])
	const historyRef = useRef<HTMLDivElement>(null)
	const contentRef = useRef<HTMLDivElement>(null)
	const [hasScrolled, setHasScrolled] = useState(false)
	const previousScrollDistanceFromBottomRef = useRef(0)
	const updateScrollFade = useCallback(() => {
		const history = historyRef.current
		if (!history) return
		setHasScrolled(history.scrollTop > 1)
	}, [])

	useEffect(() => {
		const history = historyRef.current
		const content = contentRef.current
		if (!history || !content) return
		// Cover viewport resizing, streaming content and expanding board-change cards.
		const observer = new ResizeObserver(updateScrollFade)
		observer.observe(history)
		observer.observe(content)
		updateScrollFade()
		return () => observer.disconnect()
	}, [updateScrollFade])

	useEffect(() => {
		if (!historyRef.current) return

		// If a new prompt is submitted by the user, scroll to the bottom
		if (historyItems.at(-1)?.type === 'prompt') {
			if (previousScrollDistanceFromBottomRef.current <= 0) {
				historyRef.current.scrollTo(0, historyRef.current.scrollHeight)
				previousScrollDistanceFromBottomRef.current = 0
			}
			return
		}

		// If the user is scrolled to the bottom, keep them there while new actions appear
		if (previousScrollDistanceFromBottomRef.current <= 0) {
			const scrollDistanceFromBottom =
				historyRef.current.scrollHeight -
				historyRef.current.scrollTop -
				historyRef.current.clientHeight

			if (scrollDistanceFromBottom > 0) {
				historyRef.current.scrollTo(0, historyRef.current.scrollHeight)
			}
		}
	}, [historyRef, historyItems])

	// Keep track of the user's scroll position
	const handleScroll = () => {
		if (!historyRef.current) return
		const scrollDistanceFromBottom =
			historyRef.current.scrollHeight -
			historyRef.current.scrollTop -
			historyRef.current.clientHeight

		previousScrollDistanceFromBottomRef.current = scrollDistanceFromBottom
		updateScrollFade()
	}

	const isGenerating = useValue('isGenerating', () => agent.requests.isGenerating(), [agent])

	return (
		<div className="chat-history-viewport" data-scroll-top={hasScrolled}>
		<div className="chat-history flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-2 pt-5" role="log" aria-label="Conversation" ref={historyRef} onScroll={handleScroll}>
			<div ref={contentRef} className="flex min-h-0 grow shrink-0 flex-col gap-6">
			{!sections.length && <div className="conversation-welcome">
				<h3>What are we learning?</h3>
				<p>Tell Socratica what you want to understand. Work it through together on the board.</p>
				{onExample && <div className="welcome-examples" aria-label="Try a question">
					{examples.map(({ label, prompt }) => <button key={label} type="button" onClick={() => onExample(prompt)}>
						{label}<ArrowUpRight aria-hidden="true" />
					</button>)}
				</div>}
				{!voiceActive && <Button type="button" variant="secondary" size="sm" onClick={() => void agent.voice.start()}><Mic /> Start hands-free</Button>}
				<p className="welcome-hint">In hands-free mode, speak to ask a follow-up at any time. Find saved lessons under Lessons.</p>
			</div>}
			{sections.map((section, i) => {
				return (
					<ChatHistorySection
						key={'history-section-' + i}
						section={section}
						loading={i === sections.length - 1 && isGenerating}
					/>
				)
			})}
			</div>
		</div>
		</div>
	)
}
