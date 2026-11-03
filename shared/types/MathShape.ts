import type { TLShape } from 'tldraw'

export interface MathShapeProps {
	latex: string
	text: string
	fontSize: number
	color: string
	w: number
	h: number
	autoSize: boolean
}

declare module '@tldraw/tlschema' {
	export interface TLGlobalShapePropsMap { math: MathShapeProps }
}
export type MathShape = TLShape<'math'>
