import type { TldrawAgent } from '../agent/TldrawAgent'
import type { ChatHistoryActionItem } from '../../shared/types/ChatHistoryItem'
import { prepareSphereDrawing } from './LandingBoard'
import { spherePrompt } from './sphereExample'
import './sphere-playback.css'

const words = 'Look at the cut marked on the board. At height h, its radius is √(r² − h²), so its area is π(r² − h²). Give each slice a tiny thickness and add the disks from −r to r. Their volumes add up to 4πr³/3. The π comes from the circular slices, and the r³ comes from multiplying area by thickness.'.split(' ')

export function playSphereLesson(agent: TldrawAgent, composer?: DOMRect) {
	const editor = agent.editor
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
	const container = editor.getContainer()
	const draw = prepareSphereDrawing(editor, !reduced)
	let frame = 0, count = 0
	let message: ChatHistoryActionItem | undefined
	const start = performance.now()
	agent.chat.push({type:'prompt', promptSource:'user', userFacingMessage:spherePrompt, agentFacingMessage:spherePrompt, contextItems:[], selectedShapes:[]})
	container.dataset.spherePlayback = 'active'

	function advance(progress: number) {
		draw(progress)
		const length = Math.min(words.length, Math.max(1, Math.ceil(progress * words.length)))
		if (length === count) return
		count = length
		const previous = message
		message = {type:'action', action:{_type:'message', text:words.slice(0, length).join(' '), complete:true, time:0},
			diff:{added:{},updated:{},removed:{}}, acceptance:'accepted'}
		const next = message
		if (previous) agent.chat.update(history => history.map(item => item === previous ? next : item))
		else agent.chat.push(next)
	}
	let flight: Animation | undefined
	function tick(now: number) {
		const elapsed = now - start
		if (!flight && composer && !reduced) {
			const bubble = container.closest('.tldraw-agent-container')?.querySelector<HTMLElement>('.user-message')
			if (bubble) {
				const to = bubble.getBoundingClientRect()
				flight = bubble.animate([
					{transform: 'translate(' + (composer.left - to.left) + 'px,' + (composer.top - to.top) + 'px)', opacity:.45},
					{transform:'translate(0,0)', opacity:1},
				], {duration:420,easing:'cubic-bezier(.2,.8,.25,1)'})
			}
		}
		const progress = reduced ? 1 : Math.min(1, (elapsed - 440) / 3700)
		if (progress >= 0) advance(progress)
		if (progress < 1) frame = requestAnimationFrame(tick)
		else delete container.dataset.spherePlayback
	}
	frame = requestAnimationFrame(tick)
	return (finish: boolean) => {
		cancelAnimationFrame(frame)
		flight?.cancel()
		if (finish && count < words.length) advance(1)
		delete container.dataset.spherePlayback
	}
}

