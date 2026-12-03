import { useLayoutEffect, useRef } from 'react'
import { createWarpRenderer } from './warpRenderer'
import './workspace-carousel.css'

const shots = [
	{ id: 'http-request', title: 'Trace an HTTP request', alt: 'An HTTP request travels from the browser to a server and database while the tutor explains the response.', width: 2880, height: 1750 },
	{ id: 'attention-heads', title: 'Explore multi-head attention', alt: 'Token embeddings pass through query, key and value projections and attention heads on the whiteboard.', width: 2880, height: 1750 },
	{ id: 'board-overview', title: 'See both diagrams side by side', alt: 'A wide view of the HTTP request and multi-head self-attention diagrams on the same board.', width: 1792, height: 608 },
	{ id: 'transformer-layers', title: 'Follow a transformer layer', alt: 'The whiteboard shows attention equations and how token representations change across transformer layers.', width: 2864, height: 1730 },
	{ id: 'board-perspective', title: 'Explore the board in 3D', alt: 'A tilted 3D view of server, attention and algorithm design diagrams beside the tutor chat.', width: 2876, height: 1750 },
]

const aspect = 2240 / 1360
const count = shots.length
const wrap = (position: number) => ((position % count) + count) % count

export default function RecordedBoard() {
	const reel = useRef<HTMLDivElement>(null)
	const preview = useRef<HTMLDialogElement>(null)

	useLayoutEffect(() => {
		const stage = reel.current!
		const canvas = stage.querySelector('canvas')!
		const links = Array.from(stage.querySelectorAll('a'))
		const images = links.map(link => link.querySelector('img')!)
		const motion = matchMedia('(prefers-reduced-motion: reduce)')
		let width = 0, height = 0, cardWidth = 0, pitch = 0
		let transforms: Animation[] = []
		const stepMs = 8000
		let target: number | null = null
		let frame = 0, last = 0, onScreen = false, focused = false, disposed = false
		let renderer: ReturnType<typeof createWarpRenderer> = null
		let drag: { id: number; x: number; y: number; start: number; active: boolean; previousX: number; time: number; speed: number } | null = null
		let suppressClick = false

		function geometry(slot: number) {
			const x = slot * pitch
			const t = Math.min(1, Math.abs(x) / (width * .52))
			return { x, scale: 1 - .22 * t * t * (3 - 2 * t) }
		}
		function phase() { return Number(transforms[0]?.currentTime ?? 0) / stepMs }
		function seek(value: number) {
			const time = (count + wrap(value)) * stepMs
			for (const transform of transforms) transform.currentTime = time
		}
		function paint() {
			if (!renderer || !width || !height) return
			const position = phase()
			renderer.clear()
			for (let index = 0; index < count; index++) {
				const { x, scale } = geometry(wrap(position - index + count / 2) - count / 2)
				const card = cardWidth * scale
				if (Math.abs(x) < (width + card) / 2 + 1) renderer.draw(index, x, card, card / aspect, width, height)
			}
		}
		function resize() {
			const position = phase()
			width = stage.clientWidth
			height = stage.clientHeight
			if (!width || !height) return
			cardWidth = links[0].offsetWidth
			pitch = cardWidth * .89 + Math.max(7, width * .02)
			// One compositor animation per link. All five use the same clock and wrap beyond the viewport.
			const keyframes = Array.from({length: 81}, (_, i) => {
				const {x, scale} = geometry(count * (i / 80 - .5))
				return { transform: `translate3d(calc(-50% + ${x}px), -50%, 0) scale(${scale})` }
			})
			for (const transform of transforms) transform.cancel()
			transforms = links.map((link, index) => link.animate(keyframes, {
				duration: count * stepMs, iterations: Infinity, easing: 'linear', delay: -wrap(count / 2 - index) * stepMs,
			}))
			seek(position)
			renderer?.resize(width, height)
			sync()
		}
		function tick(now: number) {
			frame = 0
			if (target !== null) {
				const delta = wrap(target - phase() + count / 2) - count / 2
				const dt = last ? Math.min((now - last) / 1000, .05) : 1 / 60
				if (Math.abs(delta) < .00015 || motion.matches) {
					seek(target)
					target = null
					sync()
					return
				}
				seek(phase() + delta * (1 - Math.exp(-dt * 16)))
			}
			last = now
			paint()
			frame = requestAnimationFrame(tick)
		}
		function sync() {
			cancelAnimationFrame(frame)
			frame = last = 0
			const visible = onScreen && !document.hidden
			const playing = visible && !motion.matches && !focused && !drag?.active && target === null
			for (const transform of transforms) {
				if (playing) transform.play()
				else transform.pause()
			}
			paint()
			if (visible && (target !== null || (renderer && playing))) frame = requestAnimationFrame(tick)
		}
		function wheel(event: WheelEvent) {
			const dx = event.shiftKey ? event.deltaY || event.deltaX : event.deltaX
			if (!dx || (!event.shiftKey && Math.abs(dx) <= Math.abs(event.deltaY))) return
			const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? width : 1
			target = (target ?? phase()) - dx * unit / pitch
			sync()
		}
		function down(event: PointerEvent) {
			if (!event.isPrimary || event.button !== 0) return
			suppressClick = focused = false
			drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start: phase(), active: false, previousX: event.clientX, time: event.timeStamp, speed: 0 }
		}
		function move(event: PointerEvent) {
			if (!drag || drag.id !== event.pointerId) return
			const dx = event.clientX - drag.x
			if (!drag.active) {
				if (Math.abs(dx) < 6) return
				if (Math.abs(event.clientY - drag.y) > Math.abs(dx)) { drag = null; return }
				drag.active = true
				stage.setPointerCapture(event.pointerId)
			}
			const dt = Math.max(8, event.timeStamp - drag.time)
			drag.speed = Math.max(-2, Math.min(2, (event.clientX - drag.previousX) * 1000 / (dt * pitch)))
			drag.previousX = event.clientX
			drag.time = event.timeStamp
			target = null
			seek(drag.start + dx / pitch)
			sync()
		}
		function release(event: PointerEvent) {
			if (!drag || drag.id !== event.pointerId) return
			suppressClick = drag.active
			if (drag.active && !motion.matches && event.timeStamp - drag.time < 90 && event.type !== 'pointercancel') {
				target = phase() + drag.speed * .16
			}
			drag = null
			sync()
		}
		function click(event: MouseEvent) {
			if (suppressClick && event.detail) { event.preventDefault(); suppressClick = false }
		}
		function centerLink(index: number) {
			focused = true
			target = index
			if (motion.matches) { seek(target); target = null }
			sync()
		}
		function focus(event: FocusEvent) {
			const link = event.target as HTMLAnchorElement
			if (link.matches('a:focus-visible')) centerLink(links.indexOf(link))
		}
		function blur(event: FocusEvent) {
			if (stage.contains(event.relatedTarget as Node | null)) return
			focused = false
			sync()
		}
		function key(event: KeyboardEvent) {
			if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
			event.preventDefault()
			const index = links.indexOf(document.activeElement as HTMLAnchorElement)
			const next = wrap(index + (event.key === 'ArrowRight' ? 1 : -1))
			links[next].focus({ preventScroll: true })
			centerLink(next)
		}

		const size = new ResizeObserver(resize)
		const view = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; sync() })
		const events = new AbortController()
		const { signal } = events
		stage.addEventListener('wheel', wheel, { passive: true, signal })
		stage.addEventListener('pointerdown', down, { signal })
		stage.addEventListener('pointermove', move, { signal })
		for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) stage.addEventListener(type, release, { signal })
		stage.addEventListener('click', click, { capture: true, signal })
		stage.addEventListener('focusin', focus, { signal })
		stage.addEventListener('focusout', blur, { signal })
		stage.addEventListener('keydown', key, { signal })
		document.addEventListener('visibilitychange', sync, { signal })
		motion.addEventListener('change', sync, { signal })
		function showImages() {
			renderer?.dispose()
			renderer = null
			if (!disposed) sync()
			delete stage.dataset.warp
		}
		canvas.addEventListener('webglcontextlost', showImages, { signal })
		resize()
		size.observe(stage)
		view.observe(stage)
		Promise.all(images.map(img => img.decode())).then(() => {
			if (disposed) return
			renderer = createWarpRenderer(canvas, images, aspect)
			if (renderer) { renderer.resize(width, height); sync(); stage.dataset.warp = 'ready' }
		}).catch(showImages)
		return () => {
			disposed = true
			cancelAnimationFrame(frame)
			for (const transform of transforms) transform.cancel()
			events.abort()
			size.disconnect()
			view.disconnect()
			showImages()
		}
	}, [])

	return <section className="workspace-gallery" id="sample-board" aria-label="Workspace screenshots" aria-roledescription="carousel">
		<div className="workspace-reel" ref={reel}>
			<canvas className="workspace-lens" aria-hidden="true"/>
			{shots.map(({ id, title, alt, width, height }, index) => {
				const image = `/workspace-shots/${id}.webp`
				return <a key={id} className="workspace-shot" href={image} target="_blank" rel="noopener" draggable={false}
					onClick={event => {
						const dialog = preview.current
						const photo = dialog?.querySelector('img')
						if (!dialog || !photo) return
						event.preventDefault()
						photo.src = image
						photo.alt = alt
						dialog.showModal()
					}}
					aria-label={`View full screenshot — ${title}`}>
					<img src={image} width={width} height={height} alt={alt} draggable={false} decoding="async" fetchPriority={index === 0 ? 'high' : 'auto'}/>
				</a>
			})}
		</div>
		{import.meta.env.MODE === 'desktop' && <dialog className="desktop-shot-preview" ref={preview}
			aria-label="Workspace screenshot" onClick={event => { if (event.target === event.currentTarget) preview.current?.close() }}>
			<button type="button" aria-label="Dismiss enlarged screenshot" onClick={() => preview.current?.close()}>
				<img alt=""/>
			</button>
		</dialog>}
	</section>
}

