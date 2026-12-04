import { z } from 'zod'
import { SimpleShapeIdSchema } from '../types/ids-schema'
import { InteractiveConfigSchema } from '../types/InteractiveShape'
import { FocusedColor } from './FocusedColor'
import { FocusedDash } from './FocusedDash'
import { FocusedFillSchema } from './FocusedFill'
import { FocusedFontSize } from './FocusedFontSize'
import { FocusedGeoShapeTypeSchema } from './FocusedGeoShapeType'

const FocusedLabel = z.string()

export const FocusedTextAnchorSchema = z.enum([
	'bottom-center',
	'bottom-left',
	'bottom-right',
	'center-left',
	'center-right',
	'center',
	'top-center',
	'top-left',
	'top-right',
])

export type FocusedTextAnchor = z.infer<typeof FocusedTextAnchorSchema>

export const FocusedGeoShape = z.object({
	_type: FocusedGeoShapeTypeSchema,
	dash: FocusedDash,
	color: FocusedColor,
	fill: FocusedFillSchema,
	h: z.number(),
	note: z.string(),
	shapeId: SimpleShapeIdSchema,
	text: FocusedLabel.optional(),
	textAlign: z.enum(['start', 'middle', 'end']).optional(),
	w: z.number(),
	x: z.number(),
	y: z.number(),
})

export type FocusedGeoShape = z.infer<typeof FocusedGeoShape>

export const FocusedGeoShapePartialSchema = FocusedGeoShape.partial()
export type FocusedGeoShapePartial = z.infer<typeof FocusedGeoShapePartialSchema>

export const FocusedMathShape = z.object({
	_type: z.literal('math'), shapeId: SimpleShapeIdSchema, note: z.string(),
	latex: z.string().min(1).max(4096), text: z.string().max(1024),
	fontSize: z.number().min(8).max(160).optional(), color: FocusedColor,
	x: z.number(), y: z.number(),
}).meta({ title: 'Math Shape', description: 'Default shape for all new board mathematics: equations, fractions, integrals, roots, limits and mathematical diagram labels. Editable LaTeX typeset as vector graphics; use automatically without a formatting request. text is a readable alternative; latex is the mathematical source without dollar delimiters. Dimensions are measured automatically.' })
export type FocusedMathShape = z.infer<typeof FocusedMathShape>

const FocusedInteractiveShape = z.object({
	_type: z.literal('interactive'), shapeId: SimpleShapeIdSchema, note: z.string(),
	title: z.string().min(1).max(70), x: z.number(), y: z.number(),
	config: InteractiveConfigSchema,
}).meta({ title: 'Interactive diagram', description: 'A movable 496 by 478 canvas panel. Use graph for meaningful function plots, or projectile, free-fall, and pendulum when time or changing a parameter helps teach. All simulations start paused. Use a plain diagram or a math shape for static material.' })

const FocusedLineShape = z.object({
	_type: z.literal('line'),
	fromId: SimpleShapeIdSchema.optional().describe('Shape attached to the first endpoint, if any.'),
	toId: SimpleShapeIdSchema.optional().describe('Shape attached to the last endpoint, if any.'),
	dash: FocusedDash,
	color: FocusedColor,
	note: z.string(),
	shapeId: SimpleShapeIdSchema,
	x1: z.number(),
	x2: z.number(),
	y1: z.number(),
	y2: z.number(),
})

export type FocusedLineShape = z.infer<typeof FocusedLineShape>

const FocusedNoteShape = z.object({
	_type: z.literal('note'),
	color: FocusedColor,
	note: z.string(),
	shapeId: SimpleShapeIdSchema,
	text: FocusedLabel.optional(),
	x: z.number(),
	y: z.number(),
})

export type FocusedNoteShape = z.infer<typeof FocusedNoteShape>

const FocusedTextShape = z
	.object({
		_type: z.literal('text'),
		anchor: FocusedTextAnchorSchema,
		color: FocusedColor,
		fontSize: FocusedFontSize.optional(),
		maxWidth: z.number().nullable(),
		note: z.string(),
		shapeId: SimpleShapeIdSchema,
		text: FocusedLabel,
		x: z.number(),
		y: z.number(),
	})
	.meta({
		title: 'Text Shape',
		description:
			'A text shape is a shape that contains text. The `anchor` property indicates how the text shape is positioned and aligned. For example, the "top-left" anchor means the text shape\'s x and y coordinates are the top left corner of the text shape, and the text gets left aligned. A shape with the "bottom-center" anchor means the text shape\'s x and y coordinates are the bottom center of the text shape, and the text gets center aligned on the horizontal axis. By default, text shapes auto-size to fit their content. If you provide a `maxWidth`, the text will automatically wrap to the next line if it exceeds that width (there is no need to add manual line breaks for word wrapping).',
	})

export type FocusedTextShape = z.infer<typeof FocusedTextShape>

export const FocusedTextShapePartialSchema = FocusedTextShape.partial()
export type FocusedTextShapePartial = z.infer<typeof FocusedTextShapePartialSchema>

const FocusedArrowShape = z.object({
	_type: z.literal('arrow'),
	dash: FocusedDash,
	color: FocusedColor,
	fromId: SimpleShapeIdSchema.nullable(),
	note: z.string(),
	shapeId: SimpleShapeIdSchema,
	text: z.string().optional(),
	toId: SimpleShapeIdSchema.nullable(),
	x1: z.number(),
	x2: z.number(),
	y1: z.number(),
	y2: z.number(),
	bend: z.number().optional(),
})

export type FocusedArrowShape = z.infer<typeof FocusedArrowShape>

const FocusedDrawShape = z
	.object({
		_type: z.literal('draw'),
		dash: FocusedDash,
		color: FocusedColor,
		fill: FocusedFillSchema.optional(),
		note: z.string(),
		shapeId: SimpleShapeIdSchema,
	})
	.meta({
		title: 'Draw Shape',
		description:
			'A draw shape is a freeform shape that was drawn by the pen tool. IMPORTANT: Do not create draw shapes with the "create" action. To create new draw shapes, the AI must use the pen event because it gives more control.',
	})

export type FocusedDrawShape = z.infer<typeof FocusedDrawShape>

const FocusedUnknownShape = z
	.object({
		_type: z.literal('unknown'),
		note: z.string(),
		shapeId: SimpleShapeIdSchema,
		subType: z.string(),
		x: z.number(),
		y: z.number(),
	})
	.meta({
		title: 'Unknown Shape',
		description:
			"A special shape that is not represented by one of the canvas's core shape types. The AI cannot create these shapes, but it *can* interact with them. eg: The AI can move these shapes. The `subType` property contains the internal name of the shape's type.",
	})

export type FocusedUnknownShape = z.infer<typeof FocusedUnknownShape>

const FOCUSED_SHAPES = [
	FocusedMathShape,
	FocusedInteractiveShape,
	FocusedDrawShape,
	FocusedGeoShape,
	FocusedLineShape,
	FocusedTextShape,
	FocusedArrowShape,
	FocusedNoteShape,
	FocusedUnknownShape,
] as const
export const FocusedShapeSchema = z.union(FOCUSED_SHAPES)

export type FocusedShape = z.infer<typeof FocusedShapeSchema>

export type FocusedShapePartial = Partial<FocusedShape>

/**
 * Extract all shape type names from the schema
 */
export function getFocusedShapeSchemaNames() {
	const typeNames: FocusedShape['_type'][] = []

	for (const shapeSchema of FOCUSED_SHAPES) {
		const typeField = shapeSchema.shape._type

		if (typeField) {
			// Handle ZodLiterals (like FocusedDrawShape)
			if ('value' in typeField && typeof typeField.value === 'string') {
				typeNames.push(typeField.value)
			}
			// Handle ZodEnums (like FocusedGeoShape)
			else if ('options' in typeField && Array.isArray(typeField.options)) {
				typeNames.push(...typeField.options)
			}
		}
	}

	return typeNames
}
