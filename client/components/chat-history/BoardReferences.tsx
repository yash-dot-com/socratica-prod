import { ArrowUpRight, MapPin, Unlink } from 'lucide-react'
import { useValue } from 'tldraw'
import type { SavedBoardReference } from '../../../shared/types/BoardReference'
import { useAgent } from '../../agent/TldrawAgentAppProvider'
import { getBoardReferenceTarget } from '../../boardReferences'
import { AgentHighlightOverlayUtil } from '../../overlays/AgentHighlightOverlayUtil'
import { Button } from '../ui/button'

export function BoardReferences({ references, onNavigate }: { references: SavedBoardReference[]; onNavigate?(): void }) {
	return (
		<div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Board references">
			{references.map((reference, index) => (
				<BoardReferenceChip key={index} reference={reference} onNavigate={onNavigate} />
			))}
		</div>
	)
}

function BoardReferenceChip({ reference, onNavigate }: { reference: SavedBoardReference; onNavigate?(): void }) {
	const { editor } = useAgent()
	const available = useValue('board reference available',
		() => getBoardReferenceTarget(editor, reference) !== null, [editor, reference])
	const removed = reference.type === 'area' ? 'Board page removed' : 'Drawing removed'
	const label = available ? `Show ${reference.label} on board` : `${reference.label}: ${removed}`

	function navigate() {
		const target = getBoardReferenceTarget(editor, reference)
		if (!target) return
		onNavigate?.()
		const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
		editor.setCurrentPage(target.pageId)
		editor.zoomToBounds(target.bounds.clone().expandBy(40), {
			animation: { duration: reducedMotion ? 0 : 220 },
			inset: 40,
		})
		editor.overlays.getOverlayUtil<AgentHighlightOverlayUtil>('agent-highlight')
			.highlightReference(target.bounds, target.pageId, reference.label)
	}

	return (
		<Button type="button" variant="outline" size="sm" onClick={navigate}
			disabled={!available} aria-label={label} title={label}
			className="max-w-full border-blue-200 bg-blue-50 px-3 text-blue-800 hover:bg-blue-100 hover:text-blue-950 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200">
			{available ? <MapPin aria-hidden="true" /> : <Unlink aria-hidden="true" />}
			<span className="truncate">{reference.label}</span>
			{available ? <ArrowUpRight aria-hidden="true" /> : <span className="text-xs font-normal">· {removed}</span>}
		</Button>
	)
}
