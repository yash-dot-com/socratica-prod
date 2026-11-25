import { FormEventHandler, useCallback, useRef, useState } from 'react'
import { useValue } from 'tldraw'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { ChatHistory } from './chat-history/ChatHistory'
import { ChatInput } from './ChatInput'
import { TooltipProvider } from './ui/tooltip'
import { LocalConnections } from './LocalConnections'
import { LessonLibrary } from './LessonLibrary'
import { TeachingControls } from './TeachingControls'

export function ChatPanel({ requestedDraft }: { onNewNotebook?: () => void; forceTyping?: boolean; requestedDraft?: { id: string; text: string } }) {
	const agent = useAgent()
	const inputRef = useRef<HTMLTextAreaElement>(null)
	const [example, setExample] = useState<{ id: string; text: string }>()
	const loadDraft = (text: string) => setExample({ id: crypto.randomUUID(), text })
	const lessonPanel = useValue('conversation lesson panel', () => agent.teaching.getPanel(), [agent])

	const handleSubmit = useCallback<FormEventHandler<HTMLFormElement>>(
		async (e) => {
			e.preventDefault()
			if (!inputRef.current) return
			const formData = new FormData(e.currentTarget)
			const value = String(formData.get('input') ?? '').trim()

			// If the user's message is empty, just cancel the current request (if there is one)
			if (value === '') {
				if (agent.requests.isGenerating()) agent.cancel()
				return
			}

			// Clear the chat input (context is cleared after it's captured in requestAgentActions)
			inputRef.current.value = ''

			// Sending a new message to the agent should interrupt the current request
			agent.interrupt({
				input: {
					agentMessages: [value],
					bounds: agent.editor.getViewportPageBounds(),
					source: 'user',
					contextItems: agent.context.getItems(),
				},
			})
		},
		[agent]
	)

	return (
		<TooltipProvider>
			<aside className="app-ui chat-panel flex min-h-0 flex-col bg-background text-foreground" aria-label="Tutor">
				<div className="tutor-scroll-region" hidden={!!lessonPanel}><ChatHistory agent={agent} onExample={loadDraft} /></div>
				{lessonPanel && <LessonLibrary onAsk={() => requestAnimationFrame(() => inputRef.current?.focus())} />}
				<div className="composer-tray">
					{!lessonPanel && <TeachingControls />}
					<ChatInput requestedDraft={requestedDraft ?? example} handleSubmit={handleSubmit} inputRef={inputRef}
						connections={import.meta.env.MODE === 'desktop' ? <LocalConnections onUseResult={loadDraft} /> : null} />
				</div>
			</aside>
		</TooltipProvider>
	)
}
