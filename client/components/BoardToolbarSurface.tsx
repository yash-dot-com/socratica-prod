import type { CSSProperties, KeyboardEvent, ReactNode, RefObject } from 'react'
import type { ToolbarOrientation, ToolbarPosition } from './BoardToolbarGrip'
import type { DockEdge } from './workspaceDock'

type Props = {
	toolbarRef: RefObject<HTMLDivElement | null>
	position: ToolbarPosition
	menuSide: DockEdge
	children: ReactNode
}

export function BoardToolbarSurface({ position, toolbarRef, menuSide, children }: Props) {
	return <div ref={toolbarRef} className={'tlui-main-toolbar tlui-main-toolbar--' + position.orientation + ' board-floating-toolbar'}
		data-dock={position.edge} data-orientation={position.orientation} data-menu-side={menuSide}
		style={{ '--toolbar-x': position.x, '--toolbar-y': position.y } as CSSProperties}>{children}</div>
}

export function navigateDrawingTools(event: KeyboardEvent<HTMLDivElement>, orientation: ToolbarOrientation) {
	if (event.altKey || event.ctrlKey || event.metaKey) return
	const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
	const current = buttons.indexOf(event.target as HTMLButtonElement)
	if (current === -1) return
	const next = orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight'
	const previous = orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft'
	const index = event.key === next ? current + 1 : event.key === previous ? current - 1
		: event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : null
	if (index === null) return
	event.preventDefault()
	event.stopPropagation()
	buttons[(index + buttons.length) % buttons.length].focus()
}
