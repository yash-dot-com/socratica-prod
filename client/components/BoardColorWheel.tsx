import { useState, type PointerEvent } from 'react'
import { useEditor } from 'tldraw'
import { applyCustomColor, defaultCustomColor, isHexColor } from '../shapes/customColor'

type Hsv = { h: number; s: number; v: number }
function fromHex(hex: string): Hsv {
	const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
	const v = Math.max(r, g, b), delta = v - Math.min(r, g, b)
	let hue = 0
	if (delta) hue = v === r ? (g-b)/delta : v === g ? 2+(b-r)/delta : 4+(r-g)/delta
	return { h: (60 * hue + 360) % 360, s: v ? delta / v : 0, v }
}
function toHex({ h, s, v }: Hsv) {
	const channel = (offset: number) => {
		const k = (offset + h / 60) % 6
		return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k, 4-k, 1)))).toString(16).padStart(2, '0')
	}
	return '#' + channel(5) + channel(3) + channel(1)
}

export function BoardColorWheel({ color }: { color: string }) {
	const editor = useEditor()
	const [open, setOpen] = useState(false)
	const [hsv, setHsv] = useState(() => fromHex(defaultCustomColor))
	const [hex, setHex] = useState(defaultCustomColor)
	function change(next: Hsv) { setHsv(next); setHex(toHex(next)) }
	function pick(event: PointerEvent<HTMLDivElement>) {
		const rect = event.currentTarget.getBoundingClientRect()
		const x = (event.clientX - rect.left) * 2 / rect.width - 1
		const y = (event.clientY - rect.top) * 2 / rect.height - 1
		change({ ...hsv, h: (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360, s: Math.min(1, Math.hypot(x,y)) })
	}
	const angle = hsv.h * Math.PI / 180
	return <div className="custom-color-control">
		<button type="button" className="custom-color-trigger" aria-expanded={open} onClick={() => {
			if (!open) { const start = isHexColor(color) ? color : defaultCustomColor; setHsv(fromHex(start)); setHex(start) }
			setOpen(!open)
		}}><i aria-hidden="true"/>Custom color</button>
		{open && <form className="custom-color-form" aria-label="Custom color" onSubmit={event => {
			event.preventDefault()
			if (isHexColor(hex)) { applyCustomColor(editor, hex.toLowerCase()); setOpen(false) }
		}}>
			<div className="custom-color-disc" aria-hidden="true" onPointerDown={e => {
				e.currentTarget.setPointerCapture(e.pointerId); pick(e)
			}} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e) }}>
				<div style={{ opacity: 1 - hsv.v }}/>
				<i style={{ left: (50 + 50 * hsv.s * Math.sin(angle)) + '%', top: (50 - 50 * hsv.s * Math.cos(angle)) + '%', background: toHex(hsv) }}/>
			</div>
			<label>Brightness<input type="range" min="0" max="100" value={Math.round(hsv.v * 100)} onChange={e => change({ ...hsv, v: Number(e.target.value) / 100 })}/></label>
			<label>Hex<input type="text" maxLength={7} spellCheck={false} value={hex} placeholder="#3478f6" onChange={e => {
				const value = e.target.value; setHex(value)
				if (isHexColor(value)) setHsv(fromHex(value))
			}}/></label>
			<button type="submit" disabled={!isHexColor(hex)}>Apply color</button>
		</form>}
	</div>
}
