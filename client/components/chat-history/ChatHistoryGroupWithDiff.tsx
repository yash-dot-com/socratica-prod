import { useCallback, useMemo, useState } from 'react'
import { ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { reverseRecordsDiff, squashRecordDiffs } from 'tldraw'
import { AgentIcon, AgentIconType } from '../../../shared/icons/AgentIcon'
import { ChatHistoryActionItem } from '../../../shared/types/ChatHistoryItem'
import { useAgent } from '../../agent/TldrawAgentAppProvider'
import { ChatHistoryGroup } from './ChatHistoryGroup'
import { getActionInfo } from './getActionInfo'
import { TldrawDiffViewer } from './TldrawDiffViewer'
import { Button } from '../ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible'

export function ChatHistoryGroupWithDiff({ group }: { group: ChatHistoryGroup }) {
	const agent = useAgent()
	const { items } = group
	const { editor } = agent
	const [open, setOpen] = useState(false)
	const diff = useMemo(() => open ? squashRecordDiffs(items.map((item) => item.diff)) : null, [items, open])

	// Accept all changes from this group
	const handleAccept = useCallback(() => {
		agent.chat.update((currentChatHistoryItems) => {
			const newItems = [...currentChatHistoryItems]
			for (const item of items) {
				const index = newItems.findIndex((v) => v === item)

				// Mark the item as accepted
				if (index !== -1) {
					newItems[index] = { ...item, acceptance: 'accepted' }
				}

				// Apply the diff if needed
				if (item.acceptance === 'rejected') {
					editor.store.applyDiff(item.diff)
				}
			}
			return newItems
		})
	}, [items, editor, agent.chat])

	// Reject all changes from this group
	const handleReject = useCallback(() => {
		agent.chat.update((currentChatHistoryItems) => {
			const newItems = [...currentChatHistoryItems]
			for (const item of items) {
				const index = newItems.findIndex((v) => v === item)

				// Mark the item as rejected
				if (index !== -1) {
					newItems[index] = { ...item, acceptance: 'rejected' }
				}

				// Reverse the diff if needed
				if (item.acceptance !== 'rejected') {
					const reverseDiff = reverseRecordsDiff(item.diff)
					editor.store.applyDiff(reverseDiff)
				}
			}
			return newItems
		})
	}, [items, editor, agent.chat])

	// Get the acceptance status of the group
	// If all items are accepted, the group is accepted
	// If all items are rejected, the group is rejected
	// Otherwise, the group is pending
	const acceptance = useMemo<ChatHistoryActionItem['acceptance']>(() => {
		if (items.length === 0) return 'pending'
		const acceptance = items[0].acceptance
		for (let i = 1; i < items.length; i++) {
			if (items[i].acceptance !== acceptance) {
				return 'pending'
			}
		}
		return acceptance
	}, [items])

	const steps = useMemo(
		() => items.map((item) => getActionInfo(item.action, agent)),
		[items, agent]
	)

	return (
		<Collapsible open={open} onOpenChange={setOpen} className="min-w-0">
			<CollapsibleTrigger render={<Button variant="ghost" size="sm" className="chat-disclosure-trigger text-muted-foreground" />}>
					<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} aria-hidden="true" className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} />
					<span>Board changes</span>
					<span className="font-normal">· {items.length} {items.length === 1 ? 'change' : 'changes'}</span>
					{acceptance !== 'pending' && <span className="font-normal">· {acceptance === 'accepted' ? 'Accepted' : 'Rejected'}</span>}
				</CollapsibleTrigger>
			<CollapsibleContent>
				<div className="ml-2 space-y-2 border-l pl-2 pt-1">
					<div className="flex flex-wrap items-center gap-2">
						<Button size="xs" variant="outline" onClick={handleReject} disabled={acceptance === 'rejected'}>
							{acceptance === 'rejected' ? 'Rejected' : 'Reject'}
						</Button>
						<Button size="xs" onClick={handleAccept} disabled={acceptance === 'accepted'}>
							{acceptance === 'accepted' ? 'Accepted' : 'Accept'}
						</Button>
					</div>
					<DiffSteps steps={steps} />
					{open && diff && <div className="overflow-hidden rounded-lg border"><TldrawDiffViewer diff={diff} /></div>}
				</div>
			</CollapsibleContent>
		</Collapsible>
	)

}

interface DiffStep {
	icon: AgentIconType | null
	description: string | null
}

function DiffSteps({ steps }: { steps: DiffStep[] }) {
	let previousDescription = ''
	return (
		<div className="chat-text-detail max-h-36 space-y-2 overflow-y-auto">
			{steps.map((step, i) => {
				if (!step.description) return null

				if (step.description === previousDescription) return null
				previousDescription = step.description
				return (
					<div className="flex items-start gap-2" key={'intent-' + i}>
						{step.icon && (
							<span className="chat-action-icon shrink-0 [&_svg]:size-3">
								<AgentIcon type={step.icon} />
							</span>
						)}
						{step.description}
					</div>
				)
			})}
		</div>
	)
}
