import { memo, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Group2d, Mat, getColorValue, intersectLineSegmentPolygon, pointInPolygon, useValue, type Editor, type TLImageShape, type TLShapeId, type VecLike } from 'tldraw'
import { shapeColor } from '../shapes/customColor'
import './board-depth-models.css'

type Contour = { points: VecLike[]; closed: boolean }
type Size = { x: number; y: number; w: number; h: number }

function wallSegments(contours: Contour[], mask?: VecLike[]) {
	const segments: { a: VecLike; b: VecLike; corner: boolean }[] = []
	for (const contour of contours) {
		const pts = contour.points
		for (let i = 0; i < pts.length - (contour.closed ? 0 : 1); i++) {
			const a = pts[i], b = pts[(i + 1) % pts.length]
			if (Math.hypot(b.x - a.x, b.y - a.y) < .05) continue
			const cuts = mask ? intersectLineSegmentPolygon(a, b, mask) : null
			const pieces = cuts?.length ? [a, ...cuts, b].sort((p, q) => (p.x - q.x) * (b.x - a.x) + (p.y - q.y) * (b.y - a.y)) : [a, b]
			for (let j = 1; j < pieces.length; j++) {
				const start = pieces[j - 1], end = pieces[j]
				if (mask && !pointInPolygon({ x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }, mask)) continue
				segments.push({ a: start, b: end, corner: pts.length < 12 || i % Math.ceil(pts.length / 10) === 0 })
			}
		}
	}
	return segments
}

function ContourWalls({ contours, mask, depth }: { contours: Contour[]; mask?: VecLike[]; depth: number }) {
	return wallSegments(contours, mask).map(({ a, b, corner }, i) => {
		const dx = b.x - a.x, dy = b.y - a.y, angle = Math.atan2(dy, dx)
		return <i key={i} className="depth-model-wall" style={{ width: Math.hypot(dx, dy), height: depth,
			borderLeftWidth: corner ? 1 : 0, background: `color-mix(in srgb, currentColor ${15 + 7 * Math.cos(angle - .7)}%, transparent)`,
			transform: `translate(${a.x}px,${a.y}px) rotateZ(${angle}rad) rotateX(-90deg)` }} />
	})
}

// An ellipse's widest section is the exact ellipse on the board. Its latitude and meridian
// curves occupy real CSS 3D planes, so a circle becomes a round body without replacing its face.
function EllipseModel({ bounds, stackRadius }: { bounds: Size; stackRadius: number }) {
	const rx = bounds.w / 2, ry = bounds.h / 2, rz = Math.min(rx, ry)
	const center = `translate(${bounds.x + rx}px,${bounds.y + ry}px)`
	if (stackRadius) {
		// A sliced sphere uses flat ellipses drawn one above another. All disks share a depth axis.
		const matrix = `matrix3d(1,0,0,0,0,${ry / rx},1,0,0,0,1,0,${bounds.x + rx},${bounds.y + ry},${-stackRadius},1)`
		return <svg className="depth-model-wire" style={{ transform: matrix }}><circle r={rx} className="depth-model-disk" /></svg>
	}
	return <>
		{[-.75, -.42, .42, .75].map(z => <svg key={z} className="depth-model-wire" style={{ transform: `${center} translateZ(${z * rz}px)` }}>
			<ellipse rx={rx * Math.sqrt(1 - z*z)} ry={ry * Math.sqrt(1 - z*z)} />
		</svg>)}
		{[0, 1, 2, 3].map(i => {
			const angle = Math.PI * i / 4, x = rx * Math.cos(angle), y = ry * Math.sin(angle)
			return <svg key={i} className="depth-model-wire" style={{ transform: `${center} rotateZ(${Math.atan2(y,x)}rad) rotateX(90deg)` }}>
				<ellipse rx={Math.hypot(x, y)} ry={rz} />
			</svg>
		})}
	</>
}

type HeightField = { heights: Float32Array; cols: number; rows: number; light: boolean; texture: string; pixels: Uint8ClampedArray }

async function readImageHeights(editor: Editor, shape: TLImageShape): Promise<HeightField | null> {
	const { assetId, w, h, crop, flipX, flipY } = shape.props
	if (!assetId || !w || !h) return null
	const src = await editor.resolveAssetUrl(assetId, { screenScale: Math.min(1, 960 / w), dpr: 1 })
	if (!src) return null
	const img = new Image()
	img.crossOrigin = 'anonymous'
	img.src = src
	await img.decode()
	const cols = Math.max(4, Math.round(25 * Math.min(1, w / h))), rows = Math.max(4, Math.round(25 * Math.min(1, h / w)))
	const sample = document.createElement('canvas')
	sample.width = cols; sample.height = rows
	const ctx = sample.getContext('2d', { willReadFrequently: true })
	if (!ctx) return null
	const start = crop?.topLeft ?? { x: 0, y: 0 }, end = crop?.bottomRight ?? { x: 1, y: 1 }
	ctx.translate(flipX ? cols : 0, flipY ? rows : 0)
	ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1)
	ctx.drawImage(img, start.x * img.naturalWidth, start.y * img.naturalHeight, (end.x - start.x) * img.naturalWidth,
		(end.y - start.y) * img.naturalHeight, 0, 0, cols, rows)
	const rgba = ctx.getImageData(0, 0, cols, rows).data
	const values = new Float32Array(cols * rows), rim: number[] = []
	for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
		const i = y * cols + x, offset = i * 4
		const outside = crop?.isCircle && Math.hypot(2*x/(cols-1)-1, 2*y/(rows-1)-1) > 1
		values[i] = outside || rgba[offset + 3] < 32 ? NaN : (.2126 * rgba[offset] + .7152 * rgba[offset+1] + .0722 * rgba[offset+2]) / 255
		if (Number.isFinite(values[i]) && (x === 0 || y === 0 || x === cols-1 || y === rows-1)) rim.push(values[i])
	}
	const background = rim.length ? rim.sort((a,b) => a-b)[Math.floor(rim.length / 2)] : 1
	// Taper cutout edges and average local brightness so surface detail stays in the texture.
	const cutout = values.some(value => !Number.isFinite(value))
	const source = values.slice()
	for (let y = 0; y < rows; y++) {
		for (let x = 0; x < cols; x++) {
			const i = y * cols + x
			if (!Number.isFinite(source[i])) continue
			let brightness = 0, weight = 0, rimDistance = 4
			for (let v = -3; v <= 3; v++) {
				for (let u = -3; u <= 3; u++) {
					const miss = y+v < 0 || y+v >= rows || x+u < 0 || x+u >= cols
					const sample = miss ? NaN : source[(y+v)*cols+x+u]
					if (!Number.isFinite(sample)) {
						rimDistance = Math.min(rimDistance, Math.hypot(u,v))
					} else {
						const contribution = 1 / (1 + u*u + v*v)
						brightness += contribution * sample
						weight += contribution
					}
				}
			}
			const contrast = Math.abs(brightness / weight - background)
			values[i] = cutout ? .03 + Math.min(1,(rimDistance-1)/3) * (.32 + .48*contrast) : .09 + .8*contrast
		}
	}
	let texture = src
	if (crop || flipX || flipY) {
		const tile = document.createElement('canvas')
		const scale = Math.min(1, 960 / Math.max(w,h))
		tile.width = Math.max(1, Math.round(w*scale))
		tile.height = Math.max(1, Math.round(h*scale))
		const paint = tile.getContext('2d')
		if (!paint) return null
		paint.translate(flipX ? tile.width : 0, flipY ? tile.height : 0)
		paint.scale(flipX ? -1 : 1, flipY ? -1 : 1)
		paint.drawImage(img, start.x*img.naturalWidth,start.y*img.naturalHeight,(end.x-start.x)*img.naturalWidth,(end.y-start.y)*img.naturalHeight,0,0,tile.width,tile.height)
		texture = tile.toDataURL('image/png')
	}
	return { heights: values, cols, rows, light: background < .45, texture, pixels: rgba }
}

/** Build a continuous surface and join its exposed edges to the original image plane. */
function ReliefSurface({ field, w, h, depth, mask }: { field: HeightField; w: number; h: number; depth: number; mask?: VecLike[] }) {
	const { heights, cols, rows, pixels } = field
	const dx = w / (cols - 1), dy = h / (rows - 1)
	const vertices = Array.from(heights, (value, index) => {
		const x = index % cols * dx, y = Math.floor(index / cols) * dy
		return { x, y, z: value * depth, visible: Number.isFinite(value) && (!mask || pointInPolygon({ x, y }, mask)) }
	})
	const faces = []
	const boundary = new Map<string, [number, number]>()
	function traceEdge(start: number, end: number) {
		const key = Math.min(start, end) + ':' + Math.max(start, end)
		if (!boundary.delete(key)) boundary.set(key, [start, end])
	}
	for (let row = 0; row < rows - 1; row++) {
		for (let col = 0; col < cols - 1; col++) {
			const index = row * cols + col, x = col * dx, y = row * dy
			const [a, b, c, d] = [index, index + 1, index + cols, index + cols + 1]
			for (const far of [false, true]) {
				const [first, second, third] = far ? [b, d, c] : [a, b, c]
				if (![first, second, third].every(i => vertices[i].visible)) continue
				traceEdge(first, second)
				traceEdge(second, third)
				traceEdge(third, first)
				const slopeX = (far ? vertices[d].z - vertices[c].z : vertices[b].z - vertices[a].z) / dx
				const slopeY = (far ? vertices[d].z - vertices[b].z : vertices[c].z - vertices[a].z) / dy
				const z = far ? vertices[b].z + vertices[c].z - vertices[d].z : vertices[a].z
				// Slightly overlap neighboring faces to cover antialiasing seams at fractional zoom.
				const overlap = .9 / Math.min(dx, dy)
				const centroid = far ? 2/3 : 1/3
				const left = x - dx * overlap * centroid, top = y - dy * overlap * centroid
				const faceZ = z + slopeX * (left-x) + slopeY * (top-y)
				faces.push(<i key={index + '-' + far} className="depth-texture-face" style={{
					width: dx * (1+overlap), height: dy * (1+overlap), backgroundPosition: `${-left}px ${-top}px`,
					clipPath: far ? 'polygon(100% 0,100% 100%,0 100%)' : 'polygon(0 0,100% 0,0 100%)',
					transform: `matrix3d(1,0,${slopeX},0,0,1,${slopeY},0,0,0,1,0,${left},${top},${faceZ},1)`,
				}} />)
			}
		}
	}
	const sides = Array.from(boundary, ([key, [start, end]]) => {
		const a = vertices[start], b = vertices[end], height = Math.max(a.z, b.z)
		const rgb = [0, 1, 2].map(channel => Math.round((pixels[4 * start + channel] + pixels[4 * end + channel]) * .39))
		return <i key={key} className="depth-texture-side" style={{
			width: 1, height, backgroundColor: `rgb(${rgb.join(' ')})`,
			clipPath: `polygon(0 0,100% 0,100% ${100*b.z/height}%,0 ${100*a.z/height}%)`,
			transform: `matrix3d(${b.x-a.x},${b.y-a.y},${b.z-a.z},0,0,0,-1,0,0,1,0,0,${a.x},${a.y},${a.z},1)`,
		}} />
	})
	return <div className="depth-texture" style={{
		'--image-texture': `url(${JSON.stringify(field.texture)})`, '--image-size': `${w}px ${h}px`,
	} as CSSProperties}>{faces}{sides}</div>
}

const ImageRelief = memo(function ImageRelief({ editor, shape, depth, mask }: { editor: Editor; shape: TLImageShape; depth: number; mask?: VecLike[] }) {
	const [field, setField] = useState<HeightField | null>(null)
	const [failed, setFailed] = useState(false)
	const { assetId, crop, flipX, flipY, w, h } = shape.props
	const asset = useValue('relief image asset', () => assetId ? editor.getAsset(assetId) : undefined, [assetId, editor])
	useEffect(() => {
		let current = true
		setField(null)
		setFailed(false)
		readImageHeights(editor, shape).then(next => {
			if (!current) return
			setField(next)
			setFailed(!next)
		}).catch(() => { if (current) setFailed(true) })
		return () => { current = false }
	}, [editor, asset, assetId, crop, flipX, flipY, w, h])
	useEffect(() => {
		if (!field) return
		const original = editor.getContainer().querySelector<HTMLElement>('.tl-shape[data-shape-id="' + CSS.escape(shape.id) + '"]')
		if (!original) return
		original.dataset.reliefSource = 'true'
		return () => { delete original.dataset.reliefSource }
	}, [editor, shape.id, field])
	if (failed) return <span className="depth-image-error" style={{ width: w }}>Upload the image file to generate its 3D surface.</span>
	if (!field) return null
	const { heights, cols, rows } = field
	// Each cross-section is a single vector path in a vertical plane. Orbiting reuses these paths.
	const wires = [false, true].flatMap(vertical => Array.from({ length: vertical ? cols : rows }, (_, k) => {
		let path = '', connected = false
		for (let n = 0; n < (vertical ? rows : cols); n++) {
			const col = vertical ? k : n, row = vertical ? n : k, z = heights[row * cols + col]
			const x = w * col / (cols-1), y = h * row / (rows-1)
			if (!Number.isFinite(z) || (mask && !pointInPolygon({x,y}, mask))) { connected = false; continue }
			path += `${connected ? 'L' : 'M'}${vertical ? y : x},${z * depth}`
			connected = true
		}
		if (!path) return null
		const transform = vertical ? `translateX(${w*k/(cols-1)}px) rotateZ(90deg)` : `translateY(${h*k/(rows-1)}px)`
		return <svg key={`${vertical}-${k}`} className="depth-model-wire depth-model-relief" style={{ transform: `${transform} rotateX(90deg)`, color: field.light ? 'white' : '#19263b' }}>
			<path d={path}/>
		</svg>
	}))
	return <><ReliefSurface field={field} w={w} h={h} depth={depth} mask={mask}/>{wires}</>
})

const DepthShape = memo(function DepthShape({ editor, id }: { editor: Editor; id: TLShapeId }) {
	const model = useValue('shape model contours', () => {
		const shape = editor.getShape(id)
		if (!shape || shape.meta.modelDepth !== true || shape.type === 'text' || editor.isShapeHidden(shape)) return null
		const opacity = editor.getShapeAncestors(shape).reduce((alpha, parent) => alpha * parent.opacity, shape.opacity)
		if (opacity === 0) return null
		const geometry = editor.getShapeGeometry(shape), transform = editor.getShapePageTransform(shape)
		const parts = geometry instanceof Group2d ? geometry.children : [geometry]
		const contours = parts.filter(p => !p.isLabel && !p.isInternal && !p.ignore).map(p => {
			const points = p.vertices
			const stride = Math.max(1, Math.ceil(points.length / 110))
			return { closed: p.isClosed, points: stride === 1 ? points : points.filter((_, i) => i % stride === 0 || i === points.length - 1) }
		})
		const bounds = geometry.bounds
		const depth = Math.max(2, Math.min(160, Math.max(Math.min(bounds.w,bounds.h) * .52, Math.max(bounds.w,bounds.h) * .08)))
		const mask = editor.getShapeMask(shape.id)
		const localMask = mask ? Mat.From(Mat.Inverse(transform)).applyToPoints(mask) : undefined
		const clipped = localMask && !contours.every(c => c.points.every(p => pointInPolygon(p,localMask))) ? localMask : undefined
		const ellipse = shape.type === 'geo' && shape.props.geo === 'ellipse' && !clipped
		let stackRadius = 0
		if (ellipse && bounds.h < bounds.w / 3 && shape.parentId.startsWith('shape:')) {
			const siblings = editor.getSortedChildIdsForParent(shape.parentId).map(child => editor.getShape(child))
			const center = shape.x + bounds.w / 2
			if (siblings.length >= 3 && siblings.every(s => s?.type === 'geo' && s.props.geo === 'ellipse' && s.props.h < s.props.w / 3 && Math.abs(s.x + s.props.w / 2 - center) < 4)) {
				stackRadius = Math.max(...siblings.map(s => s?.type === 'geo' ? s.props.w / 2 : 0))
			}
		}
		const palette = editor.getCurrentTheme().colors[editor.getColorMode()]
		const ink = shapeColor(shape) ?? getColorValue(palette, 'color' in shape.props ? shape.props.color : 'grey', 'solid')
		return { shape, depth, bounds, ellipse, stackRadius, contours, clipped, ink, opacity, transform: transform.toCssString() }
	}, [editor, id])
	if (!model) return null
	const { shape, depth, bounds, ellipse, stackRadius, contours, clipped, ink, opacity, transform } = model
	return <div data-model-shape={id} className="depth-model-shape" style={{ transform, color: ink, '--shape-model-opacity': opacity } as CSSProperties}>
		{ellipse ? <EllipseModel bounds={bounds} stackRadius={stackRadius}/> : shape.type !== 'image' && <ContourWalls contours={contours} mask={clipped} depth={depth}/>}
		{shape.type === 'image' && <ImageRelief editor={editor} shape={shape} depth={depth} mask={clipped}/>}
	</div>
})

export function BoardDepthModels({ editor }: { editor: Editor }) {
	const layer = editor.getContainer().querySelector<HTMLElement>('.tl-canvas > .tl-shapes')
	const ids = useValue('shapes with depth', () => editor.getCurrentPageShapesSorted()
		.filter(shape => shape.meta.modelDepth === true && !editor.isShapeHidden(shape))
		.map(shape => shape.id), [editor])
	const children = useMemo(() => ids.map(id => <DepthShape key={id} editor={editor} id={id}/>), [editor, ids])
	return layer && ids.length ? createPortal(<div className="board-depth-models" aria-hidden="true">{children}</div>, layer) : null
}
