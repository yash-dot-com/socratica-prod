import type { AgentAction } from '../../shared/types/AgentAction'
import type { LessonProgress } from '../../shared/types/LessonProgress'
import type { Streaming } from '../../shared/types/Streaming'

export interface PublishLesson {
	previewShapes: boolean
	send(progress: LessonProgress): Promise<void>
}

/**
 * Walk each character once. Keep only the current action, even when a provider
 * sends hundreds of shapes or splits an escape sequence across network chunks.
 */
export async function* parseActionStream(
	chunks: AsyncIterable<string>,
	prefill = '',
	publishLesson?: PublishLesson
): AsyncGenerator<Streaming<AgentAction>> {
	let prefix = prefill
	let inArray = false
	let done = false
	let current = ''
	const closers: string[] = []
	let quoted = false
	let escaped = false
	let start = Date.now()
	let lastPreview = -Infinity
	let teaching: boolean | undefined
	let progress: LessonProgress | undefined
	let stepStart = -1
	let shapeStart = -1
	let firstDraw = false
	let inspectedDraw = false

	for await (let text of chunks) {
		// Drain the rest of the provider stream for citations and provider errors.
		if (done) continue
		if (!inArray) {
			prefix += text
			const header = /^\s*\{\s*"actions"\s*:\s*\[/.exec(prefix)
			if (!header) continue
			text = prefix.slice(header[0].length)
			inArray = true
			prefix = ''
		}
		let from = 0
		let stepEnd = 0
		// Offsets are relative to the current action, across arbitrary chunk boundaries.
		const read = (start: number, end: number) => start < current.length
			? current.slice(start) + text.slice(from, end)
			: text.slice(from + start - current.length, end)
		for (let i = 0; i < text.length; i++) {
			const ch = text[i]
			if (!closers.length) {
				if (ch === ']') { done = true; break }
				if (ch === ',' || /\s/.test(ch)) continue
				if (ch !== '{') throw new Error('The tutor returned an invalid action.')
				from = i
			}
			if (quoted) {
				if (escaped) escaped = false
				else if (ch === '\\') escaped = true
				else if (ch === '"') quoted = false
				continue
			}
			if (ch === '"') quoted = true
			else if (ch === '{') {
				if (progress && closers.length === 3 && closers[2] === ']') stepStart = current.length + i - from
				if (firstDraw && closers.length === 7) shapeStart = current.length + i - from
				closers.push('}')
			} else if (ch === '[') {
				if (publishLesson && !progress && closers.length === 2 && closers[1] === '}') {
					// Confirm the actual JSON path once. Nonstandard key order falls
					// back to full snapshots, never a guessed plan or operation.
					const header = JSON.parse(read(0, i) + '[]}}')
					const plan = header?.plan
					if (header._type === 'teach' && Array.isArray(plan?.steps) && plan.id && plan.title && plan.strategy) {
						teaching = true
						progress = { type: 'lesson-progress', planId: plan.id, stepOffset: 0, steps: [], shapes: [] }
						yield { ...header, complete: false, time: Date.now() - start }
					}
				}
				if (publishLesson?.previewShapes && progress && !inspectedDraw && !progress.stepOffset && !progress.steps.length &&
					stepStart >= 0 && closers.length === 6 && closers[4] === ']' && closers[5] === '}') {
					// Only the first operation of the first step can be previewed
					// before the full step is available for playback validation.
					inspectedDraw = true
					const step = JSON.parse(read(stepStart, i) + '[]}]}')
					const op = step.operations?.[0]
					firstDraw = op?.type === 'draw' && Array.isArray(op.shapes) && op.shapes.length === 0
				}
				closers.push(']')
			} else if (ch === '}' || ch === ']') {
				if (closers.pop() !== ch) throw new Error('The tutor returned an invalid action.')
				if (progress && firstDraw && ch === '}' && closers.length === 7 && shapeStart >= 0) {
					progress.shapes.push(JSON.parse(read(shapeStart, i + 1)))
					shapeStart = -1
				}
				if (firstDraw && ch === ']' && closers.length === 6) firstDraw = false
				// A real closing brace at action.plan.steps[i]. Never infer a
				// finished lesson step by repairing an incomplete JSON object.
				if (ch === '}' && closers.length === 3 && closers[1] === '}' && closers[2] === ']') {
					if (progress && stepStart >= 0) {
						progress.steps.push(JSON.parse(read(stepStart, i + 1)))
						stepStart = -1
					} else stepEnd = i + 1
				}
				if (!closers.length) {
					const action = JSON.parse(current + text.slice(from, i + 1))
					current = ''
					teaching = undefined
					progress = undefined
					firstDraw = inspectedDraw = false
					stepStart = shapeStart = -1
					stepEnd = 0
					lastPreview = -Infinity
					yield { ...action, complete: true, time: Date.now() - start }
					start = Date.now()
				}
			}
		}
		if (!closers.length) continue
		const closedStep = stepEnd && teaching !== false ? current + text.slice(from, stepEnd) + ']}}' : ''
		current += text.slice(from)
		if (progress && publishLesson && (progress.steps.length || progress.shapes.length)) {
			// A closed step already contains its shapes. Batch bursts into a
			// single update and drop redundant previews in the same chunk.
			if (progress.steps.length) progress.shapes = []
			await publishLesson.send(progress)
			progress = { ...progress, stepOffset: progress.stepOffset + progress.steps.length, steps: [], shapes: [] }
		}
		if (closedStep) {
			const snapshot = JSON.parse(closedStep)
			if (snapshot._type && snapshot._type !== 'teach') teaching = false
			if (snapshot._type === 'teach' && Array.isArray(snapshot.plan?.steps)) {
				teaching = true
				yield { ...snapshot, complete: false, time: Date.now() - start }
				continue
			}
		}
		// Subsequent lesson snapshots are needed only at step boundaries.
		if (teaching) continue
		// Partial JSON is for live previews only. Never promote a guessed closing
		// brace to a completed board edit when a provider stops mid-action.
		if (escaped || Date.now() - lastPreview < 50) continue
		// A chunk ending in a digit may be halfway through a coordinate.
		// Keep the previous completed fields when the next key has yet to arrive.
		if (!quoted && /[0-9]$/.test(current)) continue
		const suffix = (quoted ? '"' : '') + [...closers].reverse().join('')
		let preview
		try { preview = JSON.parse((quoted ? current : current.replace(/,\s*$/, '')) + suffix) } catch { continue }
		if (!preview._type || Object.keys(preview).length < 2) continue
		if (preview._type === 'teach') {
			if (!Array.isArray(preview.plan?.steps)) continue
			teaching = true
			preview.plan.steps = []
		}
		lastPreview = Date.now()
		yield { ...preview, complete: false, time: lastPreview - start }
	}

	if (!inArray && prefix.trim()) {
		// Also accept valid JSON with metadata preceding the actions array.
		const response = JSON.parse(prefix)
		if (!Array.isArray(response?.actions)) throw new Error('The tutor returned an invalid response.')
		for (const action of response.actions) yield { ...action, complete: true, time: Date.now() - start }
	}
	if (closers.length) throw new Error('The reply ended partway through a drawing step. Completed steps are saved.')
}
