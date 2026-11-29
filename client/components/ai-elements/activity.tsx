import { CheckmarkCircle02Icon, CircleIcon, CircleDotIcon, HelpCircleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { type ReactNode } from 'react'
import { ProgressText } from './loading'
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceDescription, TraceIcon, TraceLine, TraceTitle } from '../ui/trace'

export function Activity({ icon, title, description, status, children }: {
	icon: typeof CircleIcon
	title: string
	description?: string
	status?: 'pending' | 'running' | 'error'
	children?: ReactNode
}) {
	const line = <TraceLine status={status}>
		<TraceIcon><HugeiconsIcon icon={icon} strokeWidth={1.7} /></TraceIcon>
		<TraceTitle>{status === 'running' ? <ProgressText>{title}</ProgressText> : title}</TraceTitle>
		{description && <TraceDescription>{description}</TraceDescription>}
	</TraceLine>

	return <Trace>{children ? <TraceCollapsible>
		<TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
		<TraceCollapsibleContent>{children}</TraceCollapsibleContent>
	</TraceCollapsible> : line}</Trace>
}

export function QueueStep({ title, question, status, children }: {
	title: string
	question?: string
	status: 'done' | 'running' | 'pending' | 'current' | 'error'
	children?: ReactNode
}) {
	const completed = status === 'done'
	const line = <TraceLine status={completed || status === 'current' ? undefined : status}
		aria-current={status === 'running' || status === 'current' ? 'step' : undefined}>
		<TraceIcon className={completed ? 'text-[color:var(--workspace-green)]' : undefined}>
			<HugeiconsIcon icon={completed ? CheckmarkCircle02Icon : question ? HelpCircleIcon : status === 'running' ? CircleDotIcon : CircleIcon}
				strokeWidth={1.7} />
		</TraceIcon>
		{question && <span className="sr-only">Question awaiting your answer: </span>}
		<TraceTitle className="whitespace-normal">{question ?? (status === 'running' ? <ProgressText>{title}</ProgressText> : title)}</TraceTitle>
		<span className="sr-only">{completed ? 'Completed' : status === 'running' ? 'In progress' : status === 'error' ? 'Failed' : status === 'current' ? 'Current step' : 'Upcoming'}</span>
	</TraceLine>
	return children ? <TraceCollapsible>
		<TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
		<TraceCollapsibleContent className="lesson-step-detail">{children}</TraceCollapsibleContent>
	</TraceCollapsible> : line
}
