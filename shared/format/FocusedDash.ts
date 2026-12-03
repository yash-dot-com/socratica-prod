import { z } from 'zod'

export const FocusedDash = z.enum(['draw', 'solid', 'dashed', 'dotted', 'none'])
	.describe('Stroke style. Omit to use the learner’s diagram preference.').optional()
