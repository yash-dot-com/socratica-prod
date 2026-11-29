// Adapted from the AI Elements Prompt Input registry component for Base Mira.
import { ArrowTurnBackwardIcon, PauseIcon, StopIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Children, type ComponentProps, useState } from 'react'
import { cn } from 'cn'
import { VOICE_AUTO_SEND_MS } from '../../../shared/types/Voice'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from '../ui/input-group'

export function PromptInput({ className, children, ...props }: ComponentProps<'form'>) {
	return <form className={cn('w-full', className)} {...props}>
		<InputGroup className="overflow-hidden" data-slot="prompt-input">{children}</InputGroup>
	</form>
}

export function PromptInputBody({ className, ...props }: ComponentProps<'div'>) {
	return <div className={cn('contents', className)} {...props} />
}

export function PromptInputTextarea({ onKeyDown, onCompositionStart, onCompositionEnd, className, ...props }: ComponentProps<typeof InputGroupTextarea>) {
	const [composing, setComposing] = useState(false)
	return <InputGroupTextarea className={cn('field-sizing-content min-h-16 max-h-48', className)} rows={1} name="message"
		onCompositionStart={event => { setComposing(true); onCompositionStart?.(event) }}
		onCompositionEnd={event => { setComposing(false); onCompositionEnd?.(event) }}
		onKeyDown={event => {
			onKeyDown?.(event)
			if (event.defaultPrevented || event.key !== 'Enter' || event.shiftKey || composing || event.nativeEvent.isComposing) return
			event.preventDefault()
			const form = event.currentTarget.form
			if (!form?.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled) form?.requestSubmit()
		}} {...props} />
}

export function PromptInputHeader(props: Omit<ComponentProps<typeof InputGroupAddon>, 'align'>) {
	return <InputGroupAddon align="block-start" {...props} />
}

export function PromptInputFooter({ className, ...props }: Omit<ComponentProps<typeof InputGroupAddon>, 'align'>) {
	return <InputGroupAddon align="block-end" className={cn('justify-between gap-1', className)} {...props} />
}

export function PromptInputTools({ className, ...props }: ComponentProps<'div'>) {
	return <div className={cn('flex min-w-0 items-center gap-1', className)} {...props} />
}

export function PromptInputButton({ variant = 'ghost', size, children, ...props }: ComponentProps<typeof InputGroupButton>) {
	return <InputGroupButton variant={variant} size={size ?? (Children.count(children) > 1 ? 'sm' : 'icon-sm')} {...props}>{children}</InputGroupButton>
}

export function PromptInputSubmit({ stopping, pausingPlan, answering, autoSendAt, ...props }: ComponentProps<typeof InputGroupButton> & { stopping: boolean; pausingPlan?: boolean; answering?: boolean; autoSendAt?: number }) {
	const label = stopping ? pausingPlan ? 'Pause planning' : 'Stop response' : answering ? 'Send answer' : 'Send message'
	const hint = autoSendAt === undefined ? undefined : 'Sending in three seconds. Tap the draft to edit and send manually.'
	return <InputGroupButton type="submit" variant={stopping ? 'secondary' : 'default'} size="icon-sm" aria-label={label} aria-description={hint} title={hint ?? label}
		data-auto-send={autoSendAt !== undefined || undefined} {...props}>
		{autoSendAt !== undefined && <span key={autoSendAt} className="prompt-send-fill" aria-hidden="true"
			style={{ animationDuration: `${VOICE_AUTO_SEND_MS}ms` }} />}
		<HugeiconsIcon icon={stopping ? pausingPlan ? PauseIcon : StopIcon : ArrowTurnBackwardIcon} strokeWidth={2} />
	</InputGroupButton>
}
