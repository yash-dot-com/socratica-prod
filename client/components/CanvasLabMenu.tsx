import { ChartNoAxesCombined, FlaskConical, Orbit } from 'lucide-react'
import { Box, createShapeId, type Editor } from 'tldraw'
import { DEFAULT_GRAPH, DEFAULT_MOTIONS, LAB_HEIGHT, LAB_WIDTH, MOTION_HEIGHT, type InteractiveConfig, type InteractiveShape } from '../../shared/types/InteractiveShape'
import { Button } from './ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown-menu'

export function CanvasLabMenu({ editor }: { editor: Editor | undefined }) {
	const add = (title: string, config: InteractiveConfig) => {
		if (!editor || editor.isDisposed || editor.getInstanceState().isReadonly) return
		const view = editor.getViewportPageBounds()
		const height = config.kind === 'graph' ? LAB_HEIGHT : MOTION_HEIGHT
		const bounds = new Box(view.center.x - LAB_WIDTH / 2, view.center.y - height / 2, LAB_WIDTH, height)
		const occupied = editor.getCurrentPageShapes().map((shape) => editor.getShapePageBounds(shape))
		for (let i = 0; i < 10; i++) {
			const hits = occupied.filter((shape) => shape && bounds.collides(shape))
			if (hits.length === 0) break
			bounds.x = Math.max(...hits.map((shape) => shape!.maxX)) + 42
		}
		const id = createShapeId()
		editor.markHistoryStoppingPoint(`Add ${title}`)
		editor.createShape<InteractiveShape>({
			id, type: 'interactive', x: bounds.x, y: bounds.y, props: { title, config, h: height },
		}).setCurrentTool('select').select(id)
		if (!view.includes(bounds) || editor.getZoomLevel() < .8) {
			const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
			editor.zoomToBounds(bounds.clone().expandBy(26), {
				animation: { duration: reduced ? 0 : 300 }, inset: 16, targetZoom: 1,
			})
		}
	}

	return <DropdownMenu>
		<DropdownMenuTrigger asChild>
			<Button type="button" variant="ghost" size="sm" className="workspace-explore" disabled={!editor}><FlaskConical />Explore</Button>
		</DropdownMenuTrigger>
		<DropdownMenuContent align="end" className="app-ui">
			<DropdownMenuItem onSelect={() => add('Live graph', DEFAULT_GRAPH)}><ChartNoAxesCombined />Live graph</DropdownMenuItem>
			<DropdownMenuSeparator />
			<DropdownMenuItem onSelect={() => add('Projectile motion', DEFAULT_MOTIONS.projectile)}><Orbit />Projectile motion</DropdownMenuItem>
			<DropdownMenuItem onSelect={() => add('Free fall', DEFAULT_MOTIONS['free-fall'])}><Orbit />Free fall</DropdownMenuItem>
			<DropdownMenuItem onSelect={() => add('Pendulum', DEFAULT_MOTIONS.pendulum)}><Orbit />Pendulum</DropdownMenuItem>
		</DropdownMenuContent>
	</DropdownMenu>
}
