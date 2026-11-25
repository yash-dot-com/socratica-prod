import { LoaderCircle } from 'lucide-react'
import {
	ChatHistoryActionItem,
	ChatHistoryContinuationItem,
	ChatHistoryItem,
	ChatHistoryPromptItem,
} from '../../../shared/types/ChatHistoryItem'
import { useAgent } from '../../agent/TldrawAgentAppProvider'
import { ChatHistoryGroup, getActionHistoryGroups } from './ChatHistoryGroup'
import { ChatHistoryPrompt } from './ChatHistoryPrompt'

export interface ChatHistorySection {
	prompt: ChatHistoryPromptItem
	items: (ChatHistoryActionItem | ChatHistoryContinuationItem)[]
}

export function ChatHistorySection({
	section,
	loading,
}: {
	section: ChatHistorySection
	loading: boolean
}) {
	const agent = useAgent()
	const actions = section.items.filter((item) => item.type === 'action')
	const narration = actions.filter((item) => item.lesson?.kind === 'narration')
	const groups = getActionHistoryGroups(actions.filter((item) => item.lesson?.kind !== 'narration'), agent)
	return (
		<div className="flex shrink-0 flex-col gap-4">
			<ChatHistoryPrompt item={section.prompt} editor={agent.editor} />
			{groups.map((group, i) => {
				return <ChatHistoryGroup key={'chat-history-group-' + i} group={group} />
			})}
			{narration.length > 0 && <details className="lesson-narration-disclosure">
				<summary>Lesson explanations ({narration.length})</summary>
				<div className="grid gap-4 pt-3">
					{narration.map((item, i) => <ChatHistoryGroup key={i} group={{ items: [item], withDiff: false }} />)}
				</div>
			</details>}
			{loading && <div role="status" className="chat-text-detail flex items-center gap-2"><LoaderCircle className="size-3 animate-spin motion-reduce:animate-none" />{groups.length ? 'Working through your request…' : 'Reading your question…'}</div>}
		</div>
	)
}

export function getAgentHistorySections(items: ChatHistoryItem[]): ChatHistorySection[] {
	const sections: ChatHistorySection[] = []

	for (const item of items) {
		if (item.type === 'prompt') {
			// Filter out 'self' prompts from the UI
			if (item.promptSource === 'self') continue
			sections.push({ prompt: item, items: [] })
			continue
		}

		// Only add to the last section if one exists
		if (sections.length > 0) {
			sections[sections.length - 1].items.push(item)
		}
	}

	return sections
}
