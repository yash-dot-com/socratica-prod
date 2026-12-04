import { z } from 'zod'
import type { TLShape } from 'tldraw'

export const LAB_WIDTH = 496
export const LAB_HEIGHT = 478
export const MOTION_HEIGHT = 398

const axisLimit = z.number().min(-1000).max(1000)
export const GraphConfigSchema = z.object({
	kind: z.literal('graph'),
	expressions: z.array(z.string().min(1).max(140)).min(1).max(3),
	xMin: axisLimit, xMax: axisLimit, yMin: axisLimit, yMax: axisLimit,
	a: z.number().min(-10).max(10),
}).refine(({ xMin, xMax, yMin, yMax }) => xMax - xMin >= 0.1 && yMax - yMin >= 0.1,
	'The maximum on each axis must be at least 0.1 above the minimum.')

export const ProjectileConfigSchema = z.object({
	kind: z.literal('projectile'), speed: z.number().min(1).max(50),
	angle: z.number().min(5).max(85), gravity: z.number().min(1).max(25),
})
export const FreeFallConfigSchema = z.object({
	kind: z.literal('free-fall'), height: z.number().min(1).max(100), gravity: z.number().min(1).max(25),
})
export const PendulumConfigSchema = z.object({
	kind: z.literal('pendulum'), length: z.number().min(0.2).max(5),
	angle: z.number().min(5).max(30), gravity: z.number().min(1).max(25),
})
export const MotionConfigSchema = z.discriminatedUnion('kind', [ProjectileConfigSchema, FreeFallConfigSchema, PendulumConfigSchema])
const SphereSliceSchema = z.object({
	kind: z.literal('sphere-slice'), height: z.number().min(-1).max(1),
})
export type SphereSliceConfig = z.infer<typeof SphereSliceSchema>
export const DEFAULT_SPHERE: SphereSliceConfig = { kind: 'sphere-slice', height: .32 }
export const InteractiveConfigSchema = z.discriminatedUnion('kind', [GraphConfigSchema, ProjectileConfigSchema, FreeFallConfigSchema, PendulumConfigSchema, SphereSliceSchema])
export type GraphConfig = z.infer<typeof GraphConfigSchema>
export type MotionConfig = z.infer<typeof MotionConfigSchema>
export type InteractiveConfig = z.infer<typeof InteractiveConfigSchema>

export const DEFAULT_GRAPH: GraphConfig = {
	kind: 'graph', expressions: ['a*x^2'], xMin: -8, xMax: 8, yMin: -6, yMax: 10, a: 1,
}
export const DEFAULT_MOTIONS = {
	projectile: { kind: 'projectile', speed: 12, angle: 45, gravity: 9.81 },
	'free-fall': { kind: 'free-fall', height: 20, gravity: 9.81 },
	pendulum: { kind: 'pendulum', length: 1, angle: 25, gravity: 9.81 },
} as const satisfies Record<MotionConfig['kind'], MotionConfig>

interface InteractiveShapeProps {
	w: number
	h: number
	title: string
	config: InteractiveConfig
}

declare module '@tldraw/tlschema' {
	export interface TLGlobalShapePropsMap { interactive: InteractiveShapeProps }
}

export type InteractiveShape = TLShape<'interactive'>
