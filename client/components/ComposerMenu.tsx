import { ArrowLeft01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useCallback, useLayoutEffect, useRef, type ReactElement, type ReactNode } from 'react'
import { Button } from './ui/button'
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from './ui/popover'

export function ComposerChoiceMark() {
	return <HugeiconsIcon icon={Tick02Icon} strokeWidth={1.8} className="composer-choice-mark" aria-hidden="true" />
}

/** The same anchored surface hosts a picker's list and its detail pages. */
export function ComposerMenu({ trigger, open, onOpenChange, title, hideTitle = false, backLabel, onBack, align, finalFocus, children }: {
	trigger: ReactElement
	open: boolean
	onOpenChange(open: boolean): void
	title: string
	hideTitle?: boolean
	backLabel?: string
	onBack?(): void
	align: 'start' | 'end'
	finalFocus?(): HTMLElement | false | null
	children: ReactNode
}) {
	const anchor = useRef<HTMLButtonElement>(null)
	const heading = useRef<HTMLHeadingElement>(null)
	const body = useRef<HTMLDivElement>(null)
	const initialFocus = useCallback(() => hideTitle
		? body.current?.querySelector<HTMLButtonElement>('button[aria-expanded=true]') ?? body.current?.querySelector('button') ?? heading.current
		: heading.current, [hideTitle])
	useLayoutEffect(() => {
		if (open) initialFocus()?.focus({ preventScroll: true })
	}, [open, title, initialFocus])
	return <Popover modal open={open} onOpenChange={onOpenChange}>
		<PopoverTrigger ref={anchor} render={trigger} />
		<PopoverContent className="app-ui composer-menu" aria-modal="true" side="top" align={align} sideOffset={8}
			initialFocus={initialFocus} finalFocus={() => finalFocus?.() ?? anchor.current}>
			<PopoverHeader className={hideTitle ? 'sr-only' : 'composer-menu-header'}>
				{onBack && <Button type="button" variant="ghost" size="icon-sm" aria-label={backLabel} onClick={onBack}>
					<HugeiconsIcon icon={ArrowLeft01Icon} />
				</Button>}
				<PopoverTitle render={<h2 ref={heading} tabIndex={-1} />} className="flex-1">{title}</PopoverTitle>
			</PopoverHeader>
			<div className="composer-menu-body" ref={body} key={title}>{children}</div>
		</PopoverContent>
	</Popover>
}
