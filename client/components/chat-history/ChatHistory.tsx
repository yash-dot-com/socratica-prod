import { ArrowDown02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useValue } from 'tldraw'
import { TldrawAgent } from '../../agent/TldrawAgent'
import { SavedLessonTrace, TeachingControls } from '../TeachingControls'
import { Button } from '../ui/button'
import { LessonDrawingSteps } from './ChatHistoryGroupWithDiff'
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

export function ChatHistory({ agent, onAnswer, children }: {
	agent: TldrawAgent
	onAnswer(): void
	children?: ReactNode
}) {
	// Subscribe here so streamed tokens never re-render the composer or its menus.
	const sections = useValue('conversation turns', () => getAgentHistorySections(agent.chat.getHistory()), [agent])
	const historyRef = useRef<HTMLDivElement>(null)
	const contentRef = useRef<HTMLDivElement>(null)
	const [hasScrolled, setHasScrolled] = useState(false)
	const [awayFromEnd, setAwayFromEnd] = useState(false)
	const followLatest = useRef(true)
	const isGenerating = useValue('isGenerating', () => agent.requests.isGenerating(), [agent])
	const lastScrollLimit = useRef(0)
	const userScrollUntil = useRef(0)
	const noteScrollInput = () => { userScrollUntil.current = performance.now() + 400 }
	const updateScrollFade = useCallback((history: HTMLDivElement, scrollLimit: number) => {
		setHasScrolled(history.scrollTop > 1)
		setAwayFromEnd(scrollLimit - history.scrollTop > 72)
	}, [])

	useLayoutEffect(() => {
		const history = historyRef.current
		const content = contentRef.current
		if (!history || !content) return
		let openOutlines = new Set<Element>()
		const syncScroll = () => {
			if (!history.clientHeight) return
			const scrollLimit = Math.max(0, history.scrollHeight - history.clientHeight)
			const expanded = content.querySelectorAll(':is(.lesson-summary, .drawing-steps button)[aria-expanded="true"]')
			const openedOutline = Array.from(expanded).some(trigger => !openOutlines.has(trigger))
			openOutlines = new Set(expanded)
			// Leave the title in view when the learner opens a long outline.
			if (openedOutline && scrollLimit - history.scrollTop > 2) followLatest.current = false
			if (followLatest.current && Math.abs(scrollLimit - history.scrollTop) > 1) {
				history.scrollTop = scrollLimit
			}
			lastScrollLimit.current = scrollLimit
			updateScrollFade(history, scrollLimit)
		}
		const observer = new ResizeObserver(syncScroll)
		observer.observe(history)
		observer.observe(content, { box: 'border-box' })
		syncScroll()
		return () => observer.disconnect()
	}, [updateScrollFade])

	const handleScroll = () => {
		const history = historyRef.current
		if (!history?.clientHeight) return
		const scrollLimit = Math.max(0, history.scrollHeight - history.clientHeight)
		// A streaming reflow can reset scrollTop before ResizeObserver runs.
		// Only user input should interrupt following the reply.
		const limit = followLatest.current ? Math.min(scrollLimit, lastScrollLimit.current) : scrollLimit
		if (isGenerating && followLatest.current && performance.now() > userScrollUntil.current && limit - history.scrollTop > 2) {
			history.scrollTop = scrollLimit
		}
		followLatest.current = limit - history.scrollTop <= 2
		updateScrollFade(history, scrollLimit)
	}

	const reviewing = useValue('active board review', () => agent.requests.isReviewingBoard(), [agent])
	const activeLesson = useValue('live lesson drawing', () => {
		const state = agent.teaching.getState()
		if (!state || state.status === 'complete') return
		return agent.teaching.getLibrary().find(record => record.id === state.libraryId)
	}, [agent])
	const savedLessons = useValue('lessons in the conversation', () =>
		agent.teaching.getLibrary().filter(record => record.id !== agent.teaching.getState()?.libraryId
			|| agent.teaching.getState()?.status === 'complete'), [agent])
	const planning = useValue('lesson plan is streaming', () => agent.teaching.getDraft()?.status === 'preparing', [agent])

	return <div className="chat-history-viewport" data-slot="message-scroller" data-scroll-top={hasScrolled}>
		<div className="chat-history" data-slot="message-scroller-viewport" data-away-from-end={awayFromEnd || undefined} role="log" aria-label="Conversation" ref={historyRef}
			onScroll={handleScroll}
			onWheel={event => { if (event.deltaY < 0) noteScrollInput() }}
			onTouchMove={noteScrollInput}
			onPointerDown={event => { if (event.target === event.currentTarget) noteScrollInput() }}
			onKeyDown={event => { if (['ArrowUp', 'PageUp', 'Home', 'Tab', ' '].includes(event.key)) noteScrollInput() }}>
			<div ref={contentRef} className="chat-history-content" data-slot="message-scroller-content">
				{sections.map((section, index) => {
					const next = sections[index + 1]
					const lessons = savedLessons.filter(record => (index === 0 || record.historyStart >= section.startIndex)
						&& (!next || record.historyStart < next.startIndex))
					return <ChatHistorySection key={section.startIndex} section={section}
						loading={!next && isGenerating} reviewing={!next && reviewing} planning={planning}
						lesson={lessons.length ? lessons.map(record => <div className="chat-message-block" key={record.id}><LessonDrawingSteps record={record} /><SavedLessonTrace record={record} onAnswer={onAnswer} /></div>) : undefined} />
				})}
				{!sections.length && savedLessons.map(record => <div className="chat-message-block" key={record.id}><LessonDrawingSteps record={record} /><SavedLessonTrace record={record} onAnswer={onAnswer} /></div>)}
				{activeLesson && <LessonDrawingSteps record={activeLesson} />}
				<TeachingControls focusComposer={onAnswer} />
				{children}
			</div>
		</div>
		{awayFromEnd && !children && <Button type="button" variant="outline" size="icon-sm" className="chat-jump-to-latest"
			aria-label="Jump to latest message" title="Jump to latest message" onClick={() => {
				const viewport = historyRef.current
				if (!viewport) return
				followLatest.current = true
				userScrollUntil.current = 0
				viewport.scrollTop = viewport.scrollHeight
			}}><HugeiconsIcon icon={ArrowDown02Icon} strokeWidth={2} /></Button>}
	</div>
}
