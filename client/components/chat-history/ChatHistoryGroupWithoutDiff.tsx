import { useMemo, useState } from 'react'
import Markdown from 'react-markdown'
import { AgentIcon } from '../../../shared/icons/AgentIcon'
import { ChevronDownIcon } from '../../../shared/icons/ChevronDownIcon'
import { ChevronRightIcon } from '../../../shared/icons/ChevronRightIcon'
import { AgentAction } from '../../../shared/types/AgentAction'
import { ChatHistoryActionItem } from '../../../shared/types/ChatHistoryItem'
import { Streaming } from '../../../shared/types/Streaming'
import { useAgent } from '../../agent/TldrawAgentAppProvider'
import { ChatHistoryGroup } from './ChatHistoryGroup'
import { getActionInfo } from './getActionInfo'
import { Button } from '../ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible'

export function ChatHistoryGroupWithoutDiff({ group }: { group: ChatHistoryGroup }) {
	const agent = useAgent()
	const { items } = group

	const nonEmptyItems = useMemo(() => {
		return items.filter((item) => {
			const { description } = getActionInfo(item.action, agent)
			return description !== null
		})
	}, [items, agent])

	const [collapsed, setCollapsed] = useState(true)

	const complete = useMemo(() => {
		return items.every((item) => item.action.complete)
	}, [items])

	const summary = useMemo(() => {
		const time = Math.floor(items.reduce((acc, item) => acc + item.action.time, 0) / 1000)
		if (time === 0) return 'Thought for less than a second'
		if (time === 1) return 'Thought for 1 second'
		return `Thought for ${time} seconds`
	}, [items])

	if (nonEmptyItems.length === 0) {
		return null
	}

	if (nonEmptyItems.length < 2) {
		return (
			<div className="flex flex-col gap-3">
				{nonEmptyItems.map((item, i) => {
					return <ChatHistoryItem item={item} key={'action-' + i} />
				})}
			</div>
		)
	}

	const showContent = !collapsed || !complete

	return (
		<Collapsible open={showContent} onOpenChange={value => setCollapsed(!value)} className="flex flex-col gap-3">
			{complete && (
				<CollapsibleTrigger asChild><Button variant="ghost" size="sm" className="h-auto justify-start whitespace-normal px-0 text-xs text-muted-foreground">
					<span>{showContent ? <ChevronDownIcon /> : <ChevronRightIcon />}</span>
					{summary}
				</Button></CollapsibleTrigger>
			)}
			<CollapsibleContent className="space-y-3">
					{nonEmptyItems.map((item, i) => {
						return <ChatHistoryItemExpanded action={item.action} key={'action-' + i} />
					})}
			</CollapsibleContent>
		</Collapsible>
	)
}

function ChatHistoryItem({ item }: { item: ChatHistoryActionItem }) {
	const agent = useAgent()
	const { action } = item
	const { description, summary } = getActionInfo(action, agent)
	const collapsible = summary !== null
	const [collapsed, setCollapsed] = useState(collapsible)

	if (!description) return null

	return (
		<Collapsible open={!collapsed || !action.complete} onOpenChange={value => setCollapsed(!value)} className="flex min-w-0 flex-col gap-3">
			{action.complete && collapsible && (
				<CollapsibleTrigger asChild><Button variant="ghost" size="sm" className="h-auto justify-start whitespace-normal px-0 text-xs text-muted-foreground">
					<span>{collapsed ? <ChevronRightIcon /> : <ChevronDownIcon />}</span>
					{summary}
				</Button></CollapsibleTrigger>
			)}

			<CollapsibleContent><ChatHistoryItemExpanded action={action} /></CollapsibleContent>
		</Collapsible>
	)
}

function ChatHistoryItemExpanded({ action }: { action: Streaming<AgentAction> }) {
	const agent = useAgent()
	const { icon, description } = getActionInfo(action, agent)

	return (
		<div className={`flex min-w-0 items-start gap-2 text-sm ${action._type === 'message' ? 'text-foreground' : 'text-muted-foreground'}`}>
			{icon && (
				<span className="mt-1 shrink-0 [&_svg]:size-3">
					<AgentIcon type={icon} />
				</span>
			)}
			<div className="agent-action-description">
				<Markdown>{description}</Markdown>
			</div>
		</div>
	)
}
