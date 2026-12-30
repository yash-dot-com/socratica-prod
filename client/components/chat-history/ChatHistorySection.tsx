import { memo, type ReactNode } from 'react'
import type { ChatHistoryActionItem, ChatHistoryContinuationItem, ChatHistoryItem, ChatHistoryPromptItem, ChatHistoryWebSearchItem } from '../../../shared/types/ChatHistoryItem'
import { ProgressText } from '../ai-elements/loading'
import { MessageResponse, Sources } from '../ai-elements/sources'
import { Bubble, BubbleContent } from '../ui/bubble'
import { Message, MessageContent, MessageGroup } from '../ui/message'
import { ChatHistoryGroupWithDiff, isDrawingStep } from './ChatHistoryGroupWithDiff'
import { MessageContext } from './MessageContext'

export interface ChatHistorySection {
	prompt: ChatHistoryPromptItem
	items: (ChatHistoryActionItem | ChatHistoryContinuationItem | ChatHistoryWebSearchItem)[]
	startIndex: number
}

export const ChatHistorySection = memo(function ChatHistorySection({ section, loading, reviewing, planning, lesson }: {
	section: ChatHistorySection
	loading: boolean
	reviewing: boolean
	planning: boolean
	lesson?: ReactNode
}) {
	const { userFacingMessage, agentFacingMessage, promptSource, webSearch, planLesson } = section.prompt
	const text = userFacingMessage ?? agentFacingMessage
	const result = section.items.find(item => item.type === 'web-search')?.result
	const searching = !!webSearch && !result && loading
	const messages = section.items.flatMap((item) => {
		if (item.type !== 'action' || item.action._type !== 'message' || !item.action.text) return []
		return [item.action.text]
	})
	const drawings = section.items.filter((item): item is ChatHistoryActionItem => item.type === 'action' && isDrawingStep(item))
	const hasResponse = messages.some(message => message.trim())
	const hasPlan = section.items.some(item => item.type === 'action' && item.action._type === 'teach' && item.action.complete)
	const waiting = loading && !hasResponse && !hasPlan
	const latestAction = waiting ? section.items.findLast(item => item.type === 'action')?.action : undefined
	const progress = planLesson ? 'Planning lesson…'
		: !latestAction || (latestAction._type === 'think' && !latestAction.complete)
			? 'Thinking…' : 'Preparing a reply…'
	return <MessageGroup className="chat-turn">
		<div className="chat-message-block">
			{text && <Message align="end">
				<MessageContent>
					<Bubble align="end" variant="muted" className="user-message">
						<BubbleContent className={`chat-text-body chat-history-prompt-${promptSource}`}>{text}</BubbleContent>
					</Bubble>
				</MessageContent>
			</Message>}
			<MessageContext prompt={section.prompt} />
		</div>
		<div className="chat-message-block">
			{(result || (webSearch && !reviewing)) && result?.status !== 'complete' && <Sources result={result} pending={searching} />}
			{!!drawings.length && <ChatHistoryGroupWithDiff items={drawings}
				loading={loading && !reviewing && section.items.at(-1) === drawings.at(-1)} />}
			{hasResponse && <Message>
				<MessageContent className="tutor-message">
					{messages.filter(message => message.trim()).map((message, index) => <MessageResponse key={index} sources={result?.status === 'complete' ? result.sources : undefined}>{message}</MessageResponse>)}
				</MessageContent>
			</Message>}
			{result?.status === 'complete' && <Sources result={result} pending={false} />}
			{(reviewing || (waiting && !searching && !planning && !drawings.length)) && <div className="reply-progress" role="status">
				<ProgressText>{reviewing ? 'Reviewing the board…' : progress}</ProgressText>
			</div>}
			{lesson}
		</div>
	</MessageGroup>
}, (prev, next) => prev.loading === next.loading && prev.reviewing === next.reviewing &&
	prev.planning === next.planning && prev.lesson === next.lesson &&
	prev.section.prompt === next.section.prompt && prev.section.items.length === next.section.items.length &&
	prev.section.items.every((item, index) => item === next.section.items[index]))

export function getAgentHistorySections(items: ChatHistoryItem[]): ChatHistorySection[] {
	const sections: ChatHistorySection[] = []
	for (const [index, item] of items.entries()) {
		if (item.type === 'prompt') {
			if (item.promptSource !== 'self') sections.push({ prompt: item, items: [], startIndex: index })
		} else {
			sections.at(-1)?.items.push(item)
		}
	}
	return sections
}
