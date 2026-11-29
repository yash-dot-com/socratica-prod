import { Alert02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useId, useRef, useState } from 'react'
import { Button } from './button'

/** Keep the trigger in place so a second click cannot fall on the confirmation. */
export function ConfirmAction({ label, description, keepLabel, disabled, onConfirm }: {
	label: string
	description: string
	keepLabel: string
	disabled?: boolean
	onConfirm(): void
}) {
	const [open, setOpen] = useState(false)
	const id = useId()
	const trigger = useRef<HTMLButtonElement>(null)
	function close() {
		setOpen(false)
		trigger.current?.focus({ preventScroll: true })
	}
	return <div className="confirm-action" onKeyDown={event => {
		if (open && event.key === 'Escape') {
			event.preventDefault()
			event.stopPropagation()
			close()
		}
	}}>
		<Button ref={trigger} type="button" variant="destructive-outline" size="sm" disabled={disabled}
			aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
			<HugeiconsIcon icon={Alert02Icon} aria-hidden="true" />{label}…
		</Button>
		{open && <div id={id} role="group" aria-label={label} className="confirm-action-panel">
			<p id={id + '-detail'}>{description}</p>
			<div className="confirm-action-choices">
				<Button type="button" autoFocus size="sm" variant="outline" onClick={close}>{keepLabel}</Button>
				<Button type="button" size="sm" variant="destructive" disabled={disabled}
					aria-describedby={id + '-detail'} onClick={() => { close(); onConfirm() }}>{label}</Button>
			</div>
		</div>}
	</div>
}
