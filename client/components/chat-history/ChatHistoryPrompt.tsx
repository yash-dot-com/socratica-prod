import { Editor } from 'tldraw'
import { ChatHistoryPromptItem } from '../../../shared/types/ChatHistoryItem'
import { ContextItemTag } from '../ContextItemTag'
import { SelectionTag } from '../SelectionTag'

export function ChatHistoryPrompt({
	item,
	editor,
}: {
	item: ChatHistoryPromptItem
	editor: Editor
}) {
	const { contextItems, agentFacingMessage, userFacingMessage, selectedShapes, promptSource } = item

	const showTags = selectedShapes.length > 0 || contextItems.length > 0

	// Display the user-facing message if available, otherwise fall back to the agent-facing message
	const displayMessage = userFacingMessage ?? agentFacingMessage

	// Get the CSS class modifier based on the prompt source
	const sourceClass = `chat-history-prompt-${promptSource}`

	return (
		<div className="flex justify-end">
			<div className={`max-w-full space-y-2 rounded-lg bg-muted px-3 py-2.5 chat-text-body ${sourceClass}`}>
				{showTags && (
					<div className="prompt-tags">
						{selectedShapes.length > 0 && <SelectionTag />}
						{contextItems.map((contextItem, i) => (
							<ContextItemTag editor={editor} key={'context-item-' + i} item={contextItem} />
						))}
					</div>
				)}
				<span className="block whitespace-pre-wrap break-words">{displayMessage}</span>
			</div>
		</div>
	)
}
