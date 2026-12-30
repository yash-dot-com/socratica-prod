import { useLayoutEffect, useRef, useState, type KeyboardEventHandler, type ReactNode, type RefObject } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Cancel01Icon, ZoomInIcon, ZoomOutIcon } from '@hugeicons/core-free-icons'

type PreviewModalProps = {
	dialog: RefObject<HTMLDialogElement | null>
	label: string
	children: ReactNode
	controls: ReactNode
	onClose: () => void
	onKeyDown?: KeyboardEventHandler<HTMLDialogElement>
	image?: boolean
}

export function PreviewModal({ dialog, label, children, controls, onClose, onKeyDown, image }: PreviewModalProps) {
	const view = useRef<HTMLDivElement>(null)
	const workspace = useRef<HTMLDivElement>(null)
	const previousBounds = useRef<DOMRect | null>(null)
	const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null)

	function toggleZoom(x = 0.5, y = 0.5) {
		previousBounds.current = workspace.current?.getBoundingClientRect() ?? null
		setZoom(zoom ? null : { x, y })
	}

	useLayoutEffect(() => {
		const viewport = view.current
		const target = workspace.current
		if (!viewport || !target) return
		if (zoom) {
			viewport.scrollLeft = zoom.x * viewport.scrollWidth - viewport.clientWidth / 2
			viewport.scrollTop = zoom.y * viewport.scrollHeight - viewport.clientHeight / 2
		}

		// Animate from the old rectangle after the new scroll position has settled.
		const from = previousBounds.current
		previousBounds.current = null
		if (!from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
		const to = target.getBoundingClientRect()
		const animation = target.animate([
			{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width})` },
			{ transform: 'none' },
		], { duration: 320, easing: 'cubic-bezier(.22, 1, .36, 1)' })
		return () => animation.cancel()
	}, [zoom])

	return (
		<dialog ref={dialog} className="lesson-modal" aria-label={label} onKeyDown={onKeyDown}
			onClose={() => {
				setZoom(null)
				onClose()
			}}
			onClick={event => {
				if (event.target === event.currentTarget || event.target === view.current) event.currentTarget.close()
			}}>
			<div ref={view} className={zoom ? 'lesson-view zoomed' : 'lesson-view'}>
				<div className={image ? 'preview-image-wrap' : 'workspace'} ref={workspace} onClick={event => {
					const rect = event.currentTarget.getBoundingClientRect()
					toggleZoom((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height)
				}}>
					{children}
				</div>
			</div>
			<div className="lesson-controls">
				{controls}
				<button className="lesson-tool" onClick={() => toggleZoom()}
					aria-label={zoom ? 'Fit to screen' : 'Zoom in'}>
					<HugeiconsIcon icon={zoom ? ZoomOutIcon : ZoomInIcon} size={20} aria-hidden="true" />
				</button>
				<button className="lesson-tool" onClick={() => dialog.current?.close()} aria-label="Close preview">
					<HugeiconsIcon icon={Cancel01Icon} size={20} aria-hidden="true" />
				</button>
			</div>
		</dialog>
	)
}
