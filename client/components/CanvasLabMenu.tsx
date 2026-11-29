import { ChartLineData01Icon, FlaskConicalIcon, Orbit01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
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
		<DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" className="workspace-explore" disabled={!editor} />}><HugeiconsIcon icon={FlaskConicalIcon} strokeWidth={2} />Explore</DropdownMenuTrigger>
		<DropdownMenuContent align="end" className="app-ui w-40">
			<DropdownMenuItem onClick={() => add('Live graph', DEFAULT_GRAPH)}><HugeiconsIcon icon={ChartLineData01Icon} strokeWidth={2} />Live graph</DropdownMenuItem>
			<DropdownMenuSeparator />
			<DropdownMenuItem onClick={() => add('Projectile motion', DEFAULT_MOTIONS.projectile)}><HugeiconsIcon icon={Orbit01Icon} strokeWidth={2} />Projectile motion</DropdownMenuItem>
			<DropdownMenuItem onClick={() => add('Free fall', DEFAULT_MOTIONS['free-fall'])}><HugeiconsIcon icon={Orbit01Icon} strokeWidth={2} />Free fall</DropdownMenuItem>
			<DropdownMenuItem onClick={() => add('Pendulum', DEFAULT_MOTIONS.pendulum)}><HugeiconsIcon icon={Orbit01Icon} strokeWidth={2} />Pendulum</DropdownMenuItem>
		</DropdownMenuContent>
	</DropdownMenu>
}
