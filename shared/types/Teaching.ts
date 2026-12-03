import z from 'zod'
import type { TLPageId, TLShapeId, TLShape, TLBinding } from 'tldraw'
import { PenAction } from '../schema/PenAction'
import { FocusedShapeSchema } from '../format/FocusedShape'
import { BoardReferenceSchema, type SavedBoardReference } from './BoardReference'
import { SimpleShapeIdSchema } from './ids-schema'

const TokenSchema = z.object({ id: z.string().min(1), text: z.string().min(1).max(500), latex: z.string().min(1).max(4096).optional().describe('Required for every newly generated mathematical token. Optional in the data format only to load legacy saved lessons. Students do not need to request LaTeX.') })
export const TeachingOperationSchema = z.discriminatedUnion('type', [
	z.object({ type: z.literal('draw'), shapes: z.array(z.union([FocusedShapeSchema, PenAction.extend({ points: PenAction.shape.points.min(2).max(256) })])).min(1).max(100) }),
	z.object({
		type: z.literal('equation'), equationId: z.string().min(1),
		left: z.array(TokenSchema).min(1).max(24), right: z.array(TokenSchema).min(1).max(24),
		x: z.number().finite().optional(), y: z.number().finite().optional(),
	}),
	z.object({
		type: z.literal('balance-equation'), equationId: z.string().min(1),
		operation: z.enum(['add', 'subtract', 'multiply', 'divide']), operand: z.number().finite(),
	}),
	z.object({ type: z.literal('highlight'), target: BoardReferenceSchema }),
	z.object({
		type: z.literal('highlight-equation'), equationId: z.string().min(1),
		tokenIds: z.array(z.string()).min(1), label: z.string().min(1).max(80),
	}),
	z.object({ type: z.literal('reveal'), shapeIds: z.array(SimpleShapeIdSchema).min(1) }),
	z.object({ type: z.literal('hide'), shapeIds: z.array(SimpleShapeIdSchema).min(1) }),
])
export const TeachingPlanSchema = z.object({
	id: z.string().min(1).max(100), title: z.string().min(1).max(160),
	strategy: z.enum(['write-as-you-explain', 'draw-then-explain']),
	steps: z.array(z.object({
		id: z.string().min(1), intent: z.string().min(1), narration: z.string().min(1).max(2000),
		operations: z.array(TeachingOperationSchema).max(24),
		question: z.string().min(1).max(500).optional(),
	})).min(1).max(24),
})
export type TeachingPlan = z.infer<typeof TeachingPlanSchema>
export type TeachingOperation = z.infer<typeof TeachingOperationSchema>
export type EquationToken = z.infer<typeof TokenSchema>
export interface TeachingEquation {
	x: number
	nextY: number
	left: EquationToken[]
	right: EquationToken[]
	targets: Record<string, TLShapeId>
}
export interface TeachingState {
	plan: TeachingPlan
	pageId: TLPageId
	offset: { x: number; y: number }
	stepIndex: number
	operationIndex: number
	status: 'queued' | 'playing' | 'ready' | 'paused' | 'waiting' | 'complete' | 'error'
	phase: 'board' | 'narration' | 'question' | 'done'
	shapeIdMap: Record<string, string>
	createdShapeIds: string[]
	equations: Record<string, TeachingEquation>
	highlight: SavedBoardReference | null
	presentedSteps: string[]
	reviewedDiagramSteps?: string[]
	error?: string
	ownedShapeIds?: TLShapeId[]
	operationFrames?: Record<string, TeachingOperationFrame>
	narrationProgress?: { stepId: string; offset: number }
	explainedSteps?: string[]
	libraryId?: string
	sourceLessonId?: string
	initialShapeIdMap?: Record<string, string>
	narrationOnlyReplay?: boolean
}


/** Only whole, validated steps enter a preparation checkpoint. */
export interface TeachingDraft {
	id: string
	title: string
	strategy: TeachingPlan['strategy']
	steps: TeachingPlan['steps']
	goal: string
	status: 'preparing' | 'paused'
	waitForStart?: boolean
}
export interface TeachingOperationFrame {
	equations: Record<string, TeachingEquation>
	shapeIdMap: Record<string, string>
	createdShapeIds: string[]
	highlight: SavedBoardReference | null
	addedIds: TLShapeId[]
	visibility: Record<string, number>
}

export interface LessonTranscriptEntry {
	stepId: string
	references: SavedBoardReference[]
}
export interface SavedLesson {
	id: string
	createdAt?: number
	progressUnknown?: boolean
	historyStart: number
	state: TeachingState
	transcript: LessonTranscriptEntry[]
	board?: { shapes: TLShape[]; bindings: TLBinding[] }
	replayState?: TeachingState
}
