import { useEffect, useRef } from 'react'
import { BookOpen, ChevronLeft, MessageCircle, Play, RotateCcw, X } from 'lucide-react'
import { useValue } from 'tldraw'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { BoardReferences } from './chat-history/BoardReferences'
import { Button } from './ui/button'

export function LessonLibrary() {
	const agent = useAgent()
	const panel = useValue('lesson library panel', () => agent.teaching.getPanel(), [agent])
	const lessons = useValue('notebook lesson records', () => agent.teaching.getLibrary(), [agent])
	const selected = useValue('selected saved lesson', () => agent.teaching.getViewedLessonId(), [agent])
	const generating = useValue('library request active', () => agent.requests.isGenerating(), [agent])
	const closeRef = useRef<HTMLButtonElement>(null)
	const open = panel !== null
	useEffect(() => {
		if (!open) return
		const trigger = document.activeElement
		const frame = requestAnimationFrame(() => closeRef.current?.focus({ preventScroll: true }))
		return () => {
			cancelAnimationFrame(frame)
			if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
		}
	}, [open])
	const record = lessons.find((lesson) => lesson.id === selected) ?? lessons[0]
	const references = useValue('saved lesson references', () => panel === 'transcript' && record ? agent.teaching.getTranscript(record.id) : [], [agent, panel, record?.id])
	const questions = useValue('lesson discussion', () => panel === 'transcript' && record ? agent.chat.getHistory().filter((item) =>
		item.type === 'prompt' ? item.lesson?.recordId === record.id : item.type === 'action' && item.lesson?.recordId === record.id && item.lesson.kind === 'discussion'
	) : [], [agent, panel, record?.id])
	if (!panel) return null
	const run = (fn: () => void) => { try { fn() } catch (error) { agent.onError(error) } }
	const navigate = () => {
		agent.teaching.hold()
		if (agent.editor.getViewportScreenBounds().w < 760) agent.teaching.closeLibrary()
	}
	return <aside id="lesson-library" className="app-ui lesson-library" aria-label="Your saved lessons" onPointerDown={(event) => event.stopPropagation()}
		onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Escape') agent.teaching.closeLibrary() }}>
		<header className="lesson-library-heading"><div><h2>{panel === 'lessons' ? 'Saved lessons' : 'Lesson notes'}</h2></div>
			<Button ref={closeRef} type="button" variant="ghost" size="icon-sm" aria-label="Close lesson library" onClick={() => agent.teaching.closeLibrary()}><X /></Button>
		</header>
		<div className="lesson-library-content">
			{panel === 'lessons' ? lessons.length ? lessons.map((lesson) => {
				const { state } = lesson
				return <article key={lesson.id} className="saved-lesson-row" data-selected={record?.id === lesson.id}>
					<button type="button" className="saved-lesson-title" onClick={() => agent.teaching.openLibrary('transcript', lesson.id)}>{state.plan.title}</button>
					<p>{state.plan.steps.length} steps · {lesson.progressUnknown ? 'Saved plan · progress unavailable' : state.status === 'complete' ? 'Completed' : state.status === 'queued' ? 'Ready to start' : `Saved at step ${state.stepIndex + 1}`}</p>
					<div className="saved-lesson-actions">
						{(!lesson.progressUnknown && state.status !== 'complete' || lesson.replayState && lesson.replayState.status !== 'complete')
							? <Button type="button" variant="outline" size="sm" disabled={generating} onClick={() => run(() => agent.teaching.resumeLesson(lesson.id))}><Play />Resume</Button>
							: <Button type="button" variant="outline" size="sm" disabled={generating} onClick={() => run(() => agent.teaching.replayLesson(lesson.id))}><RotateCcw />Replay</Button>}
					</div>
				</article>
			}) : <div className="lesson-library-empty"><BookOpen /><p>Your lessons will appear here when a plan is prepared.</p><p>You can return to read, replay or ask about them.</p></div>
			: record && <>
				<Button type="button" variant="ghost" size="xs" onClick={() => agent.teaching.openLibrary('lessons')}><ChevronLeft />All lessons</Button>
				<h3 className="lesson-transcript-title">{record.state.plan.title}</h3>
				{!record.state.operationFrames && <p className="lesson-replay-note">Older lesson · replay follows the saved diagrams and narration.</p>}
				<div className="saved-lesson-actions"><Button type="button" size="sm" disabled={generating} onClick={() => run(() => agent.teaching.replayLesson(record.id))}><Play />Replay lesson</Button></div>
				<ol className="lesson-transcript-steps">{record.state.plan.steps.map((step, index) => <li key={step.id}>
					<details><summary>{index + 1}. {step.intent}</summary><div className="lesson-step-words">
						<p>{step.narration}</p>{step.question && <p className="lesson-step-question">{step.question}</p>}
						{!!references.find((entry) => entry.stepId === step.id)?.references.length && <BoardReferences references={references.find((entry) => entry.stepId === step.id)!.references} onNavigate={navigate} />}
						<div className="saved-lesson-actions">
							<Button type="button" variant="outline" size="xs" disabled={generating} onClick={() => run(() => agent.teaching.replayLesson(record.id, index))}><Play />Play from here</Button>
							<Button type="button" variant="ghost" size="xs" disabled={generating} onClick={() => run(() => { agent.voice.cancelReply(); agent.teaching.askAboutLesson(record.id, index); if (!agent.voice.getState().active) void agent.voice.start() })}><MessageCircle />Ask about this</Button>
						</div>
					</div></details>
				</li>)}</ol>
				{!!questions.length && <section className="lesson-discussion" aria-label="Questions about this lesson"><h3>Your questions</h3>{questions.map((item, index) => <div key={index}>
					{item.type === 'prompt' ? <p className="lesson-student-question">{item.userFacingMessage ?? item.agentFacingMessage}</p>
						: item.type === 'action' && item.action._type === 'message' ? <><p>{item.action.text}</p>{!!item.boardReferences?.length && <BoardReferences references={item.boardReferences} onNavigate={navigate} />}</> : null}
				</div>)}</section>}
			</>}
		</div>
	</aside>
}
