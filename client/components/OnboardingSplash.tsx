import { useEffect, type RefObject } from 'react'
import { cn } from 'cn'
import { Button, buttonVariants } from './ui/button'
import { DialogTitle } from './ui/dialog'

import './onboarding.css'

export function OnboardingSplash({ onStart, title }: { onStart(): void; title: RefObject<HTMLHeadingElement | null> }) {
	useEffect(() => { title.current?.focus() }, [title])
	return (
		<div className="onboarding-brand">
			<DialogTitle tabIndex={-1} ref={title}>Socratica</DialogTitle>
			<p className="onboarding-credit">powered by tldraw</p>
			<div className="onboarding-splash-actions">
				<Button className="onboarding-start" onClick={onStart}>Get started</Button>
				<a className={cn(buttonVariants({ variant: 'outline' }), 'no-underline')} data-button-variant="outline"
					href="https://www.tldraw.com/" target="_blank" rel="noreferrer">
					Check out tldraw
				</a>
			</div>
		</div>
	)
}
