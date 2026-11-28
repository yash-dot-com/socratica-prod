import { FormEventHandler, useEffect, useState } from 'react'
import { ArrowUp, Brain, Languages, MousePointer2, Plug, Scan, SlidersHorizontal, Square } from 'lucide-react'
import { useValue } from 'tldraw'
import { AGENT_MODEL_DEFINITIONS, AgentModelName } from '../../shared/models'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { ContextItemTag } from './ContextItemTag'
import { VoiceControls, VoiceLanguageChoices, VoiceStatus } from './VoiceControls'
import { SelectionTag } from './SelectionTag'
import { Button } from './ui/button'
import { Textarea } from './ui/textarea'
import {
	DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem,
	DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from './ui/dropdown-menu'

export interface ComposerDraft { id: string; text: string; append?: boolean }

export function ChatInput({ handleSubmit, inputRef, requestedDraft, onConnections, onBeforeSend, onBeforeTalk }: {
	requestedDraft?: ComposerDraft
	onConnections?(): void
	onBeforeSend?(): boolean
	onBeforeTalk?(): boolean
	forceTyping?: boolean
	onNewChat?: () => void
	newChatLabel?: string
	handleSubmit: FormEventHandler<HTMLFormElement>
	inputRef: React.RefObject<HTMLTextAreaElement | null>
}) {
	const agent = useAgent()
	const { editor } = agent
	const [inputValue, setInputValue] = useState('')
	const [appliedDraft, setAppliedDraft] = useState<string>()
	useEffect(() => {
		if (!requestedDraft) return
		const frame = requestAnimationFrame(() => inputRef.current?.focus())
		return () => cancelAnimationFrame(frame)
	}, [requestedDraft, inputRef])
	if (requestedDraft && requestedDraft.id !== appliedDraft) {
		setAppliedDraft(requestedDraft.id)
		setInputValue(requestedDraft.append && inputValue.trim() ? `${inputValue}\n\n${requestedDraft.text}` : requestedDraft.text)
	}
	const isGenerating = useValue('isGenerating', () => agent.requests.isGenerating(), [agent])
	const isContextToolActive = useValue('isContextToolActive', () => ['target-shape', 'target-area'].includes(editor.getCurrentToolId()), [editor])
	const hasSelection = useValue('composer has board selection', () => editor.getSelectedShapeIds().length > 0, [editor])
	const contextItems = useValue('contextItems', () => agent.context.getItems(), [agent])
	const modelName = useValue('modelName', () => agent.modelName.getModelName(), [agent])
	const stop = isGenerating && !inputValue.trim()
	const pick = (tool: string) => {
		editor.setCurrentTool(tool)
		requestAnimationFrame(() => editor.focus())
	}
	return <div className="chat-composer">
		<VoiceStatus onEditQuestion={(text) => {
			setInputValue((draft) => draft.trim() && draft.trim() !== text ? `${draft}\n\n${text}` : text)
			inputRef.current?.focus()
		}} />
		<form onSubmit={(event) => {
			if (inputValue.trim() && onBeforeSend?.() === false) { event.preventDefault(); return }
			handleSubmit(event); setInputValue('')
		}}>
			{(hasSelection || contextItems.length > 0) && <div className="prompt-tags composer-tags">
				{hasSelection && <SelectionTag onClick={() => editor.selectNone()} />}
				{contextItems.map((item, index) => <ContextItemTag editor={editor} item={item} key={index} onClick={() => agent.context.remove(item)} />)}
			</div>}
			<Textarea ref={inputRef} rows={2} name="input" aria-label="Message Socratica" placeholder="Ask a question…" autoComplete="off"
				value={inputValue} onChange={(event) => setInputValue(event.target.value)}
				onKeyDown={(event) => {
					if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
						event.preventDefault()
						event.currentTarget.form?.requestSubmit()
					}
				}} />
			<div className="composer-actions">
				<DropdownMenu><DropdownMenuTrigger asChild>
					<Button type="button" variant={isContextToolActive ? 'secondary' : 'ghost'} size="icon-lg" aria-label="Tutor options" title="Tutor options">
						<SlidersHorizontal />
					</Button>
				</DropdownMenuTrigger>
					<DropdownMenuContent className="app-ui tutor-options" align="start" side="top" sideOffset={8}>
						<DropdownMenuItem onSelect={() => pick('target-shape')}><MousePointer2 />Point to a shape</DropdownMenuItem>
						<DropdownMenuItem onSelect={() => pick('target-area')}><Scan />Point to an area</DropdownMenuItem>
						{isContextToolActive && <DropdownMenuItem onSelect={() => pick('select')}>Cancel pointing</DropdownMenuItem>}
						<DropdownMenuSeparator />
						<DropdownMenuSub>
							<DropdownMenuSubTrigger><Brain />Tutor model</DropdownMenuSubTrigger>
							<DropdownMenuSubContent className="app-ui tutor-options">
								<DropdownMenuRadioGroup value={modelName} onValueChange={(value) => agent.modelName.setModelName(value as AgentModelName)}>
								{Object.values(AGENT_MODEL_DEFINITIONS).filter((model) => model.provider !== 'codex' || modelName === model.name)
									.map((model) => <DropdownMenuRadioItem key={model.name} value={model.name}>{model.provider === 'codex' ? 'Codex' : model.name}</DropdownMenuRadioItem>)}
								</DropdownMenuRadioGroup>
							</DropdownMenuSubContent>
						</DropdownMenuSub>
						<DropdownMenuSub>
							<DropdownMenuSubTrigger><Languages />Spoken language</DropdownMenuSubTrigger>
							<DropdownMenuSubContent className="app-ui tutor-options"><VoiceLanguageChoices /></DropdownMenuSubContent>
						</DropdownMenuSub>
						{onConnections && <DropdownMenuItem onSelect={onConnections}><Plug />Local connections</DropdownMenuItem>}
					</DropdownMenuContent>
				</DropdownMenu>
				<VoiceControls onBeforeStart={onBeforeTalk} />
				<Button type="submit" size="icon-lg" disabled={!inputValue.trim() && !isGenerating} aria-label={stop ? 'Stop response' : 'Send message'} title={stop ? 'Stop response' : 'Send message'}>
					{stop ? <Square /> : <ArrowUp />}
				</Button>
			</div>
		</form>
	</div>
}
