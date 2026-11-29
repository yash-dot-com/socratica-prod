import z from 'zod'
import type { BoxModel, TLPageId, TLShapeId } from 'tldraw'
import { SimpleShapeIdSchema } from './ids-schema'

export const BOARD_REFERENCE_LABEL_MAX_LENGTH = 80
const labelSchema = z.string().trim().min(1).max(BOARD_REFERENCE_LABEL_MAX_LENGTH)

// Model-facing references use the same IDs and coordinates as the canvas prompt.
export const BoardReferenceSchema = z.discriminatedUnion('type', [
	z.object({
		type: z.literal('shapes'),
		label: labelSchema,
		shapeIds: z.array(SimpleShapeIdSchema).min(1).max(1000),
	}),
	z.object({
		type: z.literal('area'),
		label: labelSchema,
		bounds: z.object({
			x: z.number().finite(),
			y: z.number().finite(),
			w: z.number().finite().positive(),
			h: z.number().finite().positive(),
		}),
	}),
])

export type BoardReference = z.infer<typeof BoardReferenceSchema>

// Client-owned targets are saved with chat history, never supplied by the model.
export type SavedBoardReference = { label: string; pageId: TLPageId } & (
	| { type: 'shapes'; shapeIds: TLShapeId[] }
	| { type: 'area'; bounds: BoxModel }
)
