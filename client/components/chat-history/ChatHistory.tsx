import { useCallback, useEffect, useRef, useState } from 'react'
import { useValue } from 'tldraw'
import { TldrawAgent } from '../../agent/TldrawAgent'
import { ChatHistorySection, getAgentHistorySections } from './ChatHistorySection'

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

export function ChatHistory({ agent }: { agent: TldrawAgent }) {
	const historyItems = useValue('chatHistory', () => agent.chat.getHistory(), [agent])
	const sections = getAgentHistorySections(historyItems)
	const historyRef = useRef<HTMLDivElement>(null)
	const contentRef = useRef<HTMLDivElement>(null)
	const [scrollEdges, setScrollEdges] = useState({ top: false, bottom: false })
	const previousScrollDistanceFromBottomRef = useRef(0)
	const updateScrollEdges = useCallback(() => {
		const history = historyRef.current
		if (!history) return
		const top = history.scrollTop > 1
		const bottom = history.scrollHeight - history.scrollTop - history.clientHeight > 1
		setScrollEdges((previous) => previous.top === top && previous.bottom === bottom ? previous : { top, bottom })
	}, [])

	useEffect(() => {
		const history = historyRef.current
		const content = contentRef.current
		if (!history || !content) return
		// Cover viewport resizing, streaming content and expanding board-change cards.
		const observer = new ResizeObserver(updateScrollEdges)
		observer.observe(history)
		observer.observe(content)
		updateScrollEdges()
		return () => observer.disconnect()
	}, [updateScrollEdges])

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
		updateScrollEdges()
	}

	const isGenerating = useValue('isGenerating', () => agent.requests.isGenerating(), [agent])

	return (
		<div className="chat-history-viewport" data-scroll-top={scrollEdges.top} data-scroll-bottom={scrollEdges.bottom}>
		<div className="chat-history flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-5" role="log" aria-label="Conversation" ref={historyRef} onScroll={handleScroll}>
			<div ref={contentRef} className="flex min-h-0 grow shrink-0 flex-col gap-6">
			{!sections.length && <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-center"><p className="text-sm font-medium">Start with a question</p><p className="max-w-60 text-xs leading-relaxed text-muted-foreground">Ask Socratica to explain an idea or work through it on the board.</p></div>}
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
