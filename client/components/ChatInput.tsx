import { HelpCircleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { FormEventHandler, useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useValue } from 'tldraw'
import { ScreenshotPartUtil } from '../parts/ScreenshotPartUtil'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { ContextItemTag } from './ContextItemTag'
import { VoiceControls, VoiceStatus } from './VoiceControls'
import { SelectionTag } from './SelectionTag'
import { ContextAttachment } from './ai-elements/attachment'
import { PromptInput, PromptInputBody, PromptInputFooter, PromptInputHeader, PromptInputSubmit, PromptInputTextarea, PromptInputTools } from './ai-elements/prompt-input'
export interface ComposerDraft { id: string; text: string; append?: boolean }

function appendTranscript(draft: string, transcript: string) {
	if (!transcript) return draft
	return draft.trim() ? `${draft}\n\n${transcript}` : transcript
}

export function ChatInput({ initialText, handleSubmit, inputRef, requestedDraft, onBeforeSend, onBeforeTalk, tools, modelPicker, lessonQuestion, attachments, onRemoveAttachment }: {
	initialText?: string
	requestedDraft?: ComposerDraft
	attachments: { id: string; label: string }[]
	onRemoveAttachment(id: string): void
	lessonQuestion?: string
	tools: ReactNode
	modelPicker: ReactNode
	onBeforeSend?(): boolean
	onBeforeTalk?(): boolean
	handleSubmit: FormEventHandler<HTMLFormElement>
	inputRef: React.RefObject<HTMLTextAreaElement | null>
}) {
	const agent = useAgent()
	const { editor } = agent
	const inputId = useId()
	const questionId = useId()
	const [inputValue, setInputValue] = useState(initialText ?? '')
	const composing = Boolean(inputValue.trim())
	useEffect(() => {
		if (!composing) return
		const timer = setTimeout(() => {
			const screenshot = agent.promptPartUtils.screenshot
			if (screenshot instanceof ScreenshotPartUtil && !editor.inputs.getIsPointing()) screenshot.warm()
		}, 250)
		return () => clearTimeout(timer)
	}, [agent, editor, composing])
	const [appliedDraft, setAppliedDraft] = useState<string>()
	const transcript = useValue('dictated prompt', () => agent.voice.getState().partial, [agent])
	const dictationDeadline = useValue('dictation send deadline', () => agent.voice.getState().autoSendAt, [agent])
	const autoSendAt = inputValue.trim() ? undefined : dictationDeadline
	const value = appendTranscript(inputValue, transcript)
	const keepDictation = useCallback(() => {
		const spoken = agent.voice.takeComposerTranscript()
		if (spoken) setInputValue(draft => appendTranscript(draft, spoken))
	}, [agent])
	useEffect(() => agent.voice.registerComposerSubmit(() => {
		if (inputValue.trim()) {
			keepDictation()
			return
		}
		inputRef.current?.form?.requestSubmit()
	}), [agent, inputRef, inputValue, keepDictation])
	useEffect(() => {
		if (!requestedDraft) return
		const frame = requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }))
		return () => cancelAnimationFrame(frame)
	}, [requestedDraft, inputRef])
	if (requestedDraft && requestedDraft.id !== appliedDraft) {
		setAppliedDraft(requestedDraft.id)
		setInputValue(requestedDraft.append && inputValue.trim() ? `${inputValue}\n\n${requestedDraft.text}` : requestedDraft.text)
	}
	const isGenerating = useValue('isGenerating', () => agent.requests.isGenerating(), [agent])
	const hasSelection = useValue('composer has board selection', () => editor.getSelectedShapeIds().length > 0, [editor])
	const contextItems = useValue('contextItems', () => agent.context.getItems(), [agent])
	const preparingPlan = useValue('composer plan generation', () => agent.teaching.getDraft()?.status === 'preparing', [agent])
	const stop = isGenerating && !value.trim()
	return <>
		<VoiceStatus countingDown={autoSendAt !== undefined} onEditQuestion={(text) => {
			setInputValue((draft) => draft.trim() && draft.trim() !== text ? `${draft}\n\n${text}` : text)
			inputRef.current?.focus({ preventScroll: true })
		}} />
		<PromptInput onSubmit={event => {
			if (event.target !== event.currentTarget) return
			if (value.trim() && onBeforeSend?.() === false) { event.preventDefault(); keepDictation(); return }
			handleSubmit(event)
			setInputValue('')
		}}>
			<div className="composer-question" role="status" aria-atomic="true">
				{lessonQuestion && <label htmlFor={inputId}>
					<span className="composer-question-heading"><HugeiconsIcon icon={HelpCircleIcon} aria-hidden="true" />Your turn</span>
					<span id={questionId} className="composer-question-text">{lessonQuestion}</span>
				</label>}
			</div>
			{(hasSelection || contextItems.length > 0 || attachments.length > 0) && <ComposerContext>
				{hasSelection && <SelectionTag onClick={() => editor.selectNone()} />}
				{contextItems.map((item, index) => <ContextItemTag editor={editor} item={item} key={index} onClick={() => agent.context.remove(item)} />)}
				{attachments.map(item => <ContextAttachment key={item.id} name={item.label} onRemove={() => onRemoveAttachment(item.id)} />)}
			</ComposerContext>}
			<PromptInputBody>
				<PromptInputTextarea ref={inputRef} id={inputId} name="input" aria-label={lessonQuestion ? 'Answer lesson question' : 'Message Socratica'} aria-describedby={lessonQuestion ? questionId : undefined}
					placeholder={lessonQuestion ? 'Type your answer…' : 'What would you like to learn or visualize?'} autoComplete="off"
					value={value} onPointerDown={keepDictation} onFocus={keepDictation} onChange={event => {
						const edited = event.currentTarget.value
						agent.voice.takeComposerTranscript()
						setInputValue(edited)
					}} />
			</PromptInputBody>
			<PromptInputFooter>
				<PromptInputTools className="shrink-0">{tools}</PromptInputTools>
				<PromptInputTools>
					{modelPicker}
					<VoiceControls onBeforeStart={onBeforeTalk} onPreserveDraft={keepDictation} />
					<PromptInputSubmit stopping={stop} pausingPlan={preparingPlan} answering={!!lessonQuestion} autoSendAt={autoSendAt}
						disabled={!value.trim() && !isGenerating} />
				</PromptInputTools>
			</PromptInputFooter>
		</PromptInput>
	</>
}

function ComposerContext({ children }: { children: ReactNode }) {
	const track = useRef<HTMLDivElement>(null)
	const content = useRef<HTMLDivElement>(null)
	useEffect(() => {
		const row = track.current
		const items = content.current
		if (!row || !items) return
		const update = () => {
			row.dataset.leftFade = String(row.scrollLeft > 1)
			row.dataset.rightFade = String(row.scrollLeft + row.clientWidth < row.scrollWidth - 1)
		}
		const resize = new ResizeObserver(update)
		resize.observe(row)
		resize.observe(items)
		row.addEventListener('scroll', update, { passive: true })
		update()
		return () => { resize.disconnect(); row.removeEventListener('scroll', update) }
	}, [])
	return <PromptInputHeader className="composer-context">
		<div ref={track} className="composer-context-scroll" role="group" aria-label="Attachments">
			<div ref={content} className="composer-context-items">{children}</div>
		</div>
	</PromptInputHeader>
}
