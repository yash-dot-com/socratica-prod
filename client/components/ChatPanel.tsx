import { FormEventHandler, useCallback, useRef } from 'react'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { ChatHistory } from './chat-history/ChatHistory'
import { ChatInput } from './ChatInput'
import { TodoList } from './TodoList'
import { TeachingControls } from './TeachingControls'
import { TooltipProvider } from './ui/tooltip'

export function ChatPanel({ onNewNotebook }: { onNewNotebook?: () => void }) {
	const agent = useAgent()
	const inputRef = useRef<HTMLTextAreaElement>(null)

	const handleSubmit = useCallback<FormEventHandler<HTMLFormElement>>(
		async (e) => {
			e.preventDefault()
			if (!inputRef.current) return
			const formData = new FormData(e.currentTarget)
			const value = formData.get('input') as string

			// If the user's message is empty, just cancel the current request (if there is one)
			if (value === '') {
				agent.cancel()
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

	const handleNewChat = useCallback(() => {
		if (onNewNotebook) onNewNotebook()
		else agent.reset()
	}, [agent, onNewNotebook])

	return (
		<TooltipProvider>
			<aside className="app-ui chat-panel flex min-h-0 flex-col border-r bg-background text-foreground" aria-label="Socratica chat">
				<ChatHistory agent={agent} />
				<div className="shrink-0 space-y-3 px-4 pb-4 pt-2">
					<TeachingControls />
					<TodoList agent={agent} />
					<ChatInput handleSubmit={handleSubmit} inputRef={inputRef} onNewChat={handleNewChat} newChatLabel={onNewNotebook ? 'New notebook' : 'New conversation'} />
				</div>
			</aside>
		</TooltipProvider>
	)
}
