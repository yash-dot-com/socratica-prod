import { FormEventHandler, useCallback, useEffect, useRef, useState } from 'react'
import { useValue } from 'tldraw'
import { getAgentModelDefinition } from '../../shared/models'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { ChatHistory } from './chat-history/ChatHistory'
import { ChatInput, type ComposerDraft } from './ChatInput'
import { TooltipProvider } from './ui/tooltip'
import { getConnectionStatus, LocalConnections, tutorModels } from './LocalConnections'
import { LessonLibrary } from './LessonLibrary'
import { TeachingControls } from './TeachingControls'

export function ChatPanel({ requestedDraft }: { onNewNotebook?: () => void; forceTyping?: boolean; requestedDraft?: ComposerDraft }) {
	const agent = useAgent()
	const inputRef = useRef<HTMLTextAreaElement>(null)
	const [draft, setDraft] = useState<ComposerDraft>()
	const [connectionsOpen, setConnectionsOpen] = useState(false)
	useEffect(() => {
		if (import.meta.env.MODE !== 'desktop') return
		const controller = new AbortController()
		void getConnectionStatus(controller.signal, true).then((settings) => {
			if (!settings.canSaveKeys || localStorage.getItem('socratica:connections-intro')) return
			const selected = getAgentModelDefinition(agent.modelName.getModelName()).provider
			const available = (Object.keys(tutorModels) as (keyof typeof tutorModels)[]).find(provider => settings.providers[provider])
			if (available && selected !== 'codex' && !settings.providers[selected]) agent.modelName.setModelName(tutorModels[available])
			if (!available) setConnectionsOpen(true)
		}).catch(() => {})
		return () => controller.abort()
	}, [agent])
	useEffect(() => { if (requestedDraft) setDraft(requestedDraft) }, [requestedDraft])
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
				<div className="tutor-scroll-region" hidden={!!lessonPanel}><ChatHistory agent={agent} /></div>
				{lessonPanel && <LessonLibrary onAsk={() => requestAnimationFrame(() => inputRef.current?.focus())} />}
				{!lessonPanel && <TeachingControls />}
				<div className="composer-tray">
					<ChatInput requestedDraft={draft} handleSubmit={handleSubmit} inputRef={inputRef}
						onConnections={import.meta.env.MODE === 'desktop' ? () => setConnectionsOpen(true) : undefined} />
				</div>
				{import.meta.env.MODE === 'desktop' && <LocalConnections open={connectionsOpen} onOpenChange={(open) => {
					if (!open) localStorage.setItem('socratica:connections-intro', '1')
					setConnectionsOpen(open)
				}} onUseModel={(model) => agent.modelName.setModelName(model)}
					onUseResult={(text) => setDraft({ id: crypto.randomUUID(), text, append: true })} />}
			</aside>
		</TooltipProvider>
	)
}
