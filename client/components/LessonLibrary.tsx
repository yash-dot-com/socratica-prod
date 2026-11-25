import { useEffect, useRef } from 'react'
import { ArrowLeft, BookOpen, ChevronRight, MessageCircle, Play, RotateCcw, X } from 'lucide-react'
import { useValue } from 'tldraw'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { BoardReferences } from './chat-history/BoardReferences'
import { Button } from './ui/button'

export function LessonLibrary({ onAsk }: { onAsk?(): void } = {}) {
	const agent = useAgent()
	const panel = useValue('lesson library panel', () => agent.teaching.getPanel(), [agent])
	const lessons = useValue('notebook lesson records', () => agent.teaching.getLibrary(), [agent])
	const selected = useValue('selected saved lesson', () => agent.teaching.getViewedLessonId(), [agent])
	const generating = useValue('library request active', () => agent.requests.isGenerating(), [agent])
	const closeRef = useRef<HTMLButtonElement>(null)
	const titleRef = useRef<HTMLHeadingElement>(null)
	const open = panel !== null

	useEffect(() => {
		if (!open) return
		const trigger = document.activeElement
		return () => {
			// Opening a lesson from chat hides the original button until this pane closes.
			requestAnimationFrame(() => {
				if (document.activeElement !== document.body) return
				if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
				if (document.activeElement === document.body) document.querySelector<HTMLButtonElement>('.workspace-lessons')?.focus()
			})
		}
	}, [open])
	const record = lessons.find((lesson) => lesson.id === selected) ?? lessons[0]
	const reading = panel === 'transcript' && !!record
	const references = useValue('saved lesson references', () => reading && record ? agent.teaching.getTranscript(record.id) : [], [agent, reading, record?.id])
	const questions = useValue('lesson discussion', () => reading && record ? agent.chat.getHistory().filter((item) =>
		item.type === 'prompt' ? item.lesson?.recordId === record.id : item.type === 'action' && item.lesson?.recordId === record.id && item.lesson.kind === 'discussion'
	) : [], [agent, reading, record?.id])
	useEffect(() => {
		if (!open) return
		const frame = requestAnimationFrame(() => (reading ? titleRef.current : closeRef.current)?.focus({ preventScroll: true }))
		return () => cancelAnimationFrame(frame)
	}, [open, reading, record?.id])
	if (!panel) return null

	const run = (fn: () => void) => { try { fn() } catch (error) { agent.onError(error) } }
	const play = (fn: () => void) => run(() => { fn(); agent.teaching.closeLibrary() })
	const close = () => agent.teaching.closeLibrary()
	const navigate = () => {
		agent.teaching.hold()
		if (agent.editor.getViewportScreenBounds().w < 480) close()
	}

	return <section id="lesson-library" className="lesson-library" aria-label="Lessons"
		onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); close() } }}>
		<header className="lesson-library-heading">
			{reading ? <Button type="button" variant="ghost" size="sm" onClick={() => agent.teaching.openLibrary('lessons')}><ArrowLeft />All lessons</Button>
				: <h2>Lessons</h2>}
			<Button ref={closeRef} type="button" variant="ghost" size="icon-sm" aria-label="Back to chat" title="Back to chat" onClick={close}><X /></Button>
		</header>
		<div key={reading ? record?.id : 'list'} className="lesson-library-content">
			{!reading ? lessons.length ? lessons.map(({ id, state, progressUnknown }) =>
				<button type="button" key={id} className="saved-lesson-row" onClick={() => agent.teaching.openLibrary('transcript', id)}>
					<span className="saved-lesson-icon"><BookOpen aria-hidden="true" /></span>
					<span className="saved-lesson-copy">
						<strong>{state.plan.title}</strong>
						<small>{state.status === 'complete' || progressUnknown ? `${state.plan.steps.length} steps` : `Step ${state.stepIndex + 1} of ${state.plan.steps.length}`}</small>
					</span>
					<ChevronRight aria-hidden="true" />
				</button>) : <div className="lesson-library-empty">
					<BookOpen aria-hidden="true" />
					<h3>No lessons yet</h3>
					<p>Ask me to teach you something and you’ll find the steps here.</p>
					<Button type="button" variant="outline" onClick={() => { close(); onAsk?.() }}>Ask a question</Button>
				</div> : record && <>
				<h2 tabIndex={-1} ref={titleRef} className="lesson-transcript-title">{record.state.plan.title}</h2>
				{(() => {
					const progress = record.replayState ?? record.state
					const resume = progress.status !== 'complete' && (!record.progressUnknown || !!record.replayState)
					return <Button className="lesson-play-action" type="button" size="sm" disabled={generating}
						onClick={() => play(() => resume ? agent.teaching.resumeLesson(record.id) : agent.teaching.replayLesson(record.id))}>
						{resume ? <Play /> : <RotateCcw />}{resume ? 'Resume lesson' : 'Replay lesson'}
					</Button>
				})()}
				<ol className="lesson-transcript-steps">{record.state.plan.steps.map((step, index) => {
					const boards = references.find((entry) => entry.stepId === step.id)?.references
					return <li key={step.id}>
						<details name="lesson-step">
							<summary><span className="lesson-step-number">{index + 1}</span><span>{step.intent}</span><ChevronRight aria-hidden="true" /></summary>
							<div className="lesson-step-words">
								<p>{step.narration}</p>
								{step.question && <p className="lesson-step-question">{step.question}</p>}
								{!!boards?.length && <BoardReferences references={boards} onNavigate={navigate} />}
								<div className="saved-lesson-actions">
									<Button type="button" variant="outline" size="sm" disabled={generating}
										onClick={() => play(() => agent.teaching.replayLesson(record.id, index))}><Play />Play step</Button>
									<Button type="button" variant="ghost" size="sm" disabled={generating}
										onClick={() => run(() => { agent.voice.cancelReply(); agent.teaching.askAboutLesson(record.id, index); close(); onAsk?.() })}><MessageCircle />Ask about this</Button>
								</div>
							</div>
						</details>
					</li>
				})}</ol>
				{!!questions.length && <details className="lesson-discussion"><summary>Questions about this lesson</summary>{questions.map((item, index) => <div key={index}>
					{item.type === 'prompt' ? <p className="lesson-student-question">{item.userFacingMessage ?? item.agentFacingMessage}</p>
						: item.type === 'action' && item.action._type === 'message' ? <><p>{item.action.text}</p>{!!item.boardReferences?.length && <BoardReferences references={item.boardReferences} onNavigate={navigate} />}</> : null}
				</div>)}</details>}
			</>}
		</div>
	</section>
}
