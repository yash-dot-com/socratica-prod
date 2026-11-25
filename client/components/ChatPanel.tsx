import { FormEventHandler, useCallback, useRef, useState } from 'react'
import { BookOpen, MessageCircle } from 'lucide-react'
import { useValue } from 'tldraw'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { ChatHistory } from './chat-history/ChatHistory'
import { ChatInput } from './ChatInput'
import { TodoList } from './TodoList'
import { TooltipProvider } from './ui/tooltip'
import { Button } from './ui/button'
import { LocalConnections } from './LocalConnections'

export function ChatPanel({ requestedDraft }: { onNewNotebook?: () => void; forceTyping?: boolean; requestedDraft?: { id: string; text: string } }) {
	const agent = useAgent()
	const inputRef = useRef<HTMLTextAreaElement>(null)
	const [example, setExample] = useState<{ id: string; text: string }>()
	const loadDraft = (text: string) => setExample({ id: crypto.randomUUID(), text })
	const lessonPanel = useValue('conversation lesson panel', () => agent.teaching.getPanel(), [agent])
	const toggleLessons = () => lessonPanel ? agent.teaching.closeLibrary() : agent.teaching.openLibrary()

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
			<aside className="app-ui chat-panel flex min-h-0 flex-col border-r bg-background text-foreground" aria-label="Socratica chat">
				<header className="conversation-heading">
					<h2><MessageCircle aria-hidden="true" /> Conversation</h2>
					<div className="flex items-center gap-1">
						{import.meta.env.MODE === 'desktop' && <LocalConnections onUseResult={loadDraft} />}
						<Button type="button" size="sm" variant="ghost" aria-expanded={lessonPanel !== null} aria-controls="lesson-library" onClick={toggleLessons}><BookOpen /> Lessons</Button>
					</div>
				</header>
				<ChatHistory agent={agent} onExample={loadDraft} />
				<div className="shrink-0 space-y-3 px-4 pb-4 pt-2">
					<TodoList agent={agent} />
					<ChatInput requestedDraft={requestedDraft ?? example} handleSubmit={handleSubmit} inputRef={inputRef} />
				</div>
			</aside>
		</TooltipProvider>
	)
}
