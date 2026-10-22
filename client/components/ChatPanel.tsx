import { FormEventHandler, useCallback, useRef } from 'react'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { ChatHistory } from './chat-history/ChatHistory'
import { ChatInput } from './ChatInput'
import { TodoList } from './TodoList'
import { Plus } from 'lucide-react'
import { Button } from './ui/button'
import { Separator } from './ui/separator'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './ui/tooltip'

export function ChatPanel() {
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
		agent.reset()
	}, [agent])

	return (
		<TooltipProvider>
			<aside className="app-ui chat-panel flex min-h-0 flex-col border-l bg-background text-foreground" aria-label="Socratica chat">
				<header className="flex h-14 shrink-0 items-center justify-between px-4">
					<h1 className="text-sm font-semibold">Socratica</h1>
					<Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" aria-label="New conversation" onClick={handleNewChat}><Plus /></Button></TooltipTrigger><TooltipContent className="app-ui">New conversation</TooltipContent></Tooltip>
				</header>
				<Separator />
				<ChatHistory agent={agent} />
				<div className="shrink-0 space-y-3 p-4">
					<TodoList agent={agent} />
					<ChatInput handleSubmit={handleSubmit} inputRef={inputRef} />
				</div>
			</aside>
		</TooltipProvider>
	)
}
