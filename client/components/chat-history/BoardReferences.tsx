import { LinkOffIcon, Location01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useValue } from 'tldraw'
import type { SavedBoardReference } from '../../../shared/types/BoardReference'
import { useAgent } from '../../agent/TldrawAgentAppProvider'
import { getBoardReferenceTarget } from '../../boardReferences'
import { AgentHighlightOverlayUtil } from '../../overlays/AgentHighlightOverlayUtil'
import { Button } from '../ui/button'

export function BoardReferences({ references, onNavigate }: { references: SavedBoardReference[]; onNavigate?(): void }) {
	return references.map((reference, index) => (
		<BoardReferenceChip key={index} reference={reference}
			number={references.length > 1 ? index + 1 : undefined} onNavigate={onNavigate} />
	))
}

function BoardReferenceChip({ reference, number, onNavigate }: { reference: SavedBoardReference; number?: number; onNavigate?(): void }) {
	const { editor } = useAgent()
	const available = useValue('board reference available',
		() => getBoardReferenceTarget(editor, reference) !== null, [editor, reference])
	const removed = reference.type === 'area' ? 'Board page removed' : 'Drawing removed'
	const name = number ? `Diagram ${number}` : 'Diagram'
	const detail = available ? `Show ${reference.label} on board` : `${reference.label}: ${removed}`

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
		<Button type="button" variant="outline" size="xs" onClick={navigate}
			disabled={!available} aria-label={`${name}. ${detail}`} title={detail}>
			<HugeiconsIcon icon={available ? Location01Icon : LinkOffIcon} aria-hidden="true" />
			<span className="lesson-diagram-label">Diagram</span>{number && <span>{number}</span>}
		</Button>
	)
}
