// Private, opt-in transport for the packaged tutor. Never persist these
// fragments or use them to commit edits. The complete teach action owns that.
export interface LessonProgress {
	type: 'lesson-progress'
	planId: string
	stepOffset: number
	steps: unknown[]
	shapes: unknown[]
}
