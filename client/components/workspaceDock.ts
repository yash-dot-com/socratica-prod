export const dockEdges = ['left', 'right', 'top', 'bottom'] as const
export type DockEdge = typeof dockEdges[number]
export type Placement = DockEdge | 'floating'
export type Position = { x: number; y: number }

export const clampFraction = (value: number) => Math.max(0, Math.min(1, value))
export const isSideDock = (edge: Placement) => edge === 'left' || edge === 'right'

export function edgeAtPoint(point: Position, bounds: DOMRect, edges: readonly DockEdge[] = dockEdges): DockEdge | null {
	const distances: Record<DockEdge, number> = {
		left: point.x - bounds.left, right: bounds.right - point.x,
		top: point.y - bounds.top, bottom: bounds.bottom - point.y,
	}
	const nearest = edges.reduce((a, b) => distances[a] <= distances[b] ? a : b)
	return distances[nearest] <= 40 ? nearest : null
}

export function anchorToEdge(edge: Placement, position: Position): Position {
	return {
		x: edge === 'left' ? 0 : edge === 'right' ? 1 : position.x,
		y: edge === 'top' ? 0 : edge === 'bottom' ? 1 : position.y,
	}
}
