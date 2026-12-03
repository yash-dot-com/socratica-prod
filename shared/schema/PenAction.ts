import z from 'zod'
import { FocusedColor } from '../format/FocusedColor'
import { FocusedDash } from '../format/FocusedDash'
import { FocusedFillSchema } from '../format/FocusedFill'
import { SimpleShapeIdSchema } from '../types/ids-schema'

export const PenAction = z
	.object({
		_type: z.literal('pen'),
		dash: FocusedDash,
		shapeId: SimpleShapeIdSchema,
		color: FocusedColor,
		closed: z.boolean(),
		fill: FocusedFillSchema,
		intent: z.string(),
		points: z.array(
			z.object({
				x: z.number(),
				y: z.number(),
			})
		),
		style: z.enum(['smooth', 'straight']),
	})
	.meta({
		title: 'Pen',
		description:
			'The AI draws a freeform line with a pen. This is useful for drawing custom paths that are not available with the other available shapes. The "smooth" style will automatically smooth the line between points. The "straight" style will render a straight line between points. The "closed" property will determine if the drawn line gets automatically closed to form a complete shape or not. Remember that the pen will be *down* until the action is over. If you want to lift up the pen, start a new pen action.',
	})

export type PenAction = z.infer<typeof PenAction>
