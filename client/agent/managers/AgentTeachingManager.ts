import { atom, computed, createShapeId, structuredClone, type TLShapeId } from 'tldraw'
import { FocusedGeoShape } from '../../../shared/format/FocusedShape'
import type { LessonProgress } from '../../../shared/types/LessonProgress'
import { TeachingPlanSchema, type TeachingPlan, type TeachingState, type TeachingOperation, type TeachingDraft, type TeachingOperationFrame, type SavedLesson } from '../../../shared/types/Teaching'
import { BOARD_REFERENCE_LABEL_MAX_LENGTH, BoardReferenceSchema, type SavedBoardReference } from '../../../shared/types/BoardReference'
import { AgentHelpers } from '../../AgentHelpers'
import { getBoardReferenceTarget, saveBoardReferences } from '../../boardReferences'
import { AgentHighlightOverlayUtil } from '../../overlays/AgentHighlightOverlayUtil'
import { balancedTokens, writeEquationRow, prepareEquationRow, type PreparedEquationRow } from '../../teaching/equations'
import { prepareMathShapes, applyMathMeasurements } from '../../math/prepareMathShapes'
import type { LessonNarrator } from '../../../shared/types/Voice'
import { clearLessonText, lessonOffset, visibleLabelBounds } from '../../teaching/placement'
import { diagramReview } from '../../teaching/diagramReview'
import { checkpointHistory } from '../../teaching/checkpoint'
import { captureLessonBoard, createLessonReplay } from '../../teaching/lessonLibrary'
import { BaseAgentManager } from './BaseAgentManager'

export class AgentTeachingManager extends BaseAgentManager {
	private $state = atom<TeachingState | null>('teaching state', null)
	private $library = atom<SavedLesson[]>('saved lesson library', [])
	private $panel = atom<'lessons' | 'transcript' | null>('lesson library panel', null)
	private $viewed = atom<string | null>('viewed saved lesson', null)
	private $review = atom<{ lessonId: string; stepIndex: number } | null>('lesson question context', null)
	private deferredLibrary: { id: string; command: 'open' | 'replay' | 'resume' | 'ask'; stepId?: string } | null = null
	private $draft = atom<TeachingDraft | null>('lesson preparation checkpoint', null)
	// Streaming geometry never enters a checkpoint, saved lesson or chat history.
	private $previewShapes = atom<FocusedGeoShape[]>('first draw preview', [])
	private streamedSteps: TeachingPlan['steps'] = []
	private $readAloud = atom('teaching read aloud', false)
	private $narrator = atom<LessonNarrator | null>('lesson voice narrator', null)
	private generation = 0
	private utterance: SpeechSynthesisUtterance | null = null
	private finishSpeech: (() => void) | null = null
	private deferredCommand: 'resume' | 'next' | 'continue' | 'repeat' | 'restart' | null = null

	getState() { return this.$state.get() }
	getDraft() { return this.$draft.get() }

	getPanel() { return this.$panel.get() }
	getViewedLessonId() { return this.$viewed.get() }
	getReviewContext() { return this.$review.get() }
	private $currentLibrary = computed('lesson records with current progress', () => {
		const active = this.getState()
		return this.$library.get().map((record) => active?.libraryId !== record.id ? record
			: active.sourceLessonId ? { ...record, replayState: active } : { ...record, state: active })
	})
	getLibrary() { return this.$currentLibrary.get() }
	openLibrary(panel: 'lessons' | 'transcript' = 'lessons', id?: string) {
		this.$viewed.set(id ?? this.$viewed.get() ?? this.getState()?.libraryId ?? this.getLibrary()[0]?.id ?? null)
		this.$panel.set(panel)
	}
	closeLibrary() { this.$panel.set(null) }

	private transcript(state: TeachingState, historyStart: number, end?: number) {
		const history = this.agent.chat.getHistory().slice(historyStart, end)
		return state.plan.steps.map((step) => {
			const text = step.narration + (step.question ? `\n\n${step.question}` : '')
			const item = history.findLast((item) => item.type === 'action' && item.action._type === 'message'
				&& item.action.complete && (item.lesson?.recordId === state.libraryId || (!item.lesson?.recordId && item.action.text === text))
				&& (!item.lesson || item.lesson.stepId === step.id) && (!item.lesson?.kind || item.lesson.kind === 'narration'))
			return { stepId: step.id, references: item?.type === 'action' ? item.boardReferences ?? [] : [] }
		})
	}

	private archiveCurrent() {
		const state = this.getState()
		if (!state?.libraryId) return
		this.$library.update((records) => records.map((record) => {
			if (record.id !== state.libraryId) return record
			if (state.sourceLessonId) return { ...record, replayState: state }
			const transcript = this.transcript(state, record.historyStart)
			return { ...record, state, transcript, board: this.agent.editor.isDisposed ? record.board : captureLessonBoard(this.agent.editor, state, transcript.flatMap((entry) => entry.references)) }
		}))
	}

	loadLibrary(records: SavedLesson[]) {
		const valid = records.filter((record) => record && typeof record.id === 'string' && TeachingPlanSchema.safeParse(record.state?.plan).success)
		this.$library.set(valid.map((record) => ({ ...record, transcript: Array.isArray(record.transcript) ? record.transcript : [] })))
		// Recover earlier completed teach actions without inventing completion or timestamps.
		const history = this.agent.chat.getHistory()
		const recovered = [...this.$library.get()]
		history.forEach((item, index) => {
			if (item.type !== 'action' || item.action._type !== 'teach' || !item.action.complete) return
			if (recovered.some((record) => record.historyStart === index)) return
			const parsed = TeachingPlanSchema.safeParse(item.action.plan)
			if (!parsed.success) return
			const id = `saved-${index}-${parsed.data.id}`
			const active = this.getState()
			const useActive = active?.plan.id === parsed.data.id && !active.libraryId && history.findLastIndex((entry) => entry.type === 'action' && entry.action._type === 'teach' && entry.action.complete && entry.action.plan.id === active.plan.id) === index
			const later = history.findIndex((entry, i) => i > index && entry.type === 'action' && entry.action._type === 'teach')
			const messages = history.slice(index + 1, later < 0 ? undefined : later)
			const references = messages.flatMap((entry) => entry.type === 'action' ? entry.boardReferences ?? [] : [])
			const state: TeachingState = useActive && active ? { ...active, libraryId: id } : {
				plan: parsed.data, libraryId: id, pageId: references[0]?.pageId ?? this.agent.editor.getCurrentPageId(), offset: { x: 0, y: 0 },
				stepIndex: 0, operationIndex: 0, status: 'paused', phase: 'board', shapeIdMap: {}, createdShapeIds: [], equations: {}, highlight: null, presentedSteps: [],
			}
			const transcript = this.transcript(state, index, later < 0 ? undefined : later)
			recovered.push({ id, historyStart: index, progressUnknown: !useActive, state, transcript, board: captureLessonBoard(this.agent.editor, state, references) })
			if (useActive) this.$state.set(state)
		})
		const active = this.getState()
		if (active && !active.sourceLessonId && !recovered.some((record) => record.id === active.libraryId)) {
			const state = { ...active, libraryId: active.libraryId ?? crypto.randomUUID() }
			this.$state.set(state)
			recovered.push({ id: state.libraryId, historyStart: 0, state, transcript: this.transcript(state, 0) })
		}
		this.$library.set(recovered.sort((a, b) => b.historyStart - a.historyStart))
		this.settleCheckpoint()
	}

	getTranscript(id: string) {
		const record = this.getLibrary().find((record) => record.id === id)
		if (!record) return []
		const active = this.getState()
		return active?.libraryId === id && !active.sourceLessonId ? this.transcript(active, record.historyStart) : record.transcript
	}

	getQuestionContext() {
		const review = this.$review.get()
		const active = this.getState()
		const recordId = review?.lessonId ?? active?.libraryId
		const record = this.getLibrary().find((record) => record.id === recordId)
		if (!record) return null
		const stepIndex = review?.stepIndex ?? active?.stepIndex ?? 0
		return { record, stepIndex }
	}

	private selectLesson(id: string) {
		const record = this.getLibrary().find((record) => record.id === id)
		if (!record) throw new Error('This saved lesson is not available.')
		return record
	}

	resumeLesson(id: string) {
		if (this.agent.requests.isGenerating()) return
		this.selectLesson(id)
		this.agent.voice.cancelReply()
		this.pause()
		this.archiveCurrent()
		this.$review.set(null)
		this.$draft.set(null)
		const record = this.selectLesson(id)
		const state = record.replayState?.status === 'complete' ? record.state : record.replayState ?? record.state
		if ((record.progressUnknown && !state.sourceLessonId) || state.status === 'complete' || !this.agent.editor.getPages().some((page) => page.id === state.pageId)) { this.replayLesson(id); return }
		this.$state.set({ ...state, status: 'paused' })
		this.agent.editor.setCurrentPage(state.pageId)
		this.$viewed.set(id)
		if (!this.agent.voice.getState().active) this.$readAloud.set(true)
		this.resume()
	}

	replayLesson(id: string, stepIndex = 0) {
		if (this.agent.requests.isGenerating()) return
		const record = this.selectLesson(id)
		this.agent.voice.cancelReply()
		this.pause()
		this.archiveCurrent()
		let replay = createLessonReplay(this.agent.editor, this.selectLesson(record.id))
		this.$review.set(null)
		this.$draft.set(null)
		// Seek by restoring saved operations, without speaking preceding steps.
		seek: for (let index = 0; !replay.narrationOnlyReplay && index < Math.min(stepIndex, replay.plan.steps.length); index++) {
			for (let op = 0; op < replay.plan.steps[index].operations.length; op++) {
				const frame = replay.operationFrames?.[`${replay.plan.steps[index].id}:${op}`]
				if (!frame && !replay.narrationOnlyReplay) { stepIndex = index; break seek }
				if (frame) {
					this.$state.set(replay)
					this.mutate(() => this.restoreFrame(frame))
					replay = { ...replay, equations: frame.equations, shapeIdMap: frame.shapeIdMap, createdShapeIds: frame.createdShapeIds, highlight: frame.highlight }
				}
			}
		}
		this.$state.set({ ...replay, stepIndex: Math.max(0, Math.min(stepIndex, replay.plan.steps.length - 1)) })
		this.$viewed.set(id)
		if (!this.agent.voice.getState().active) this.$readAloud.set(true)
		this.resume()
	}

	askAboutLesson(id: string, stepIndex = 0) {
		this.hold()
		const record = this.selectLesson(id)
		const index = Math.max(0, Math.min(stepIndex, record.state.plan.steps.length - 1))
		this.$review.set({ lessonId: id, stepIndex: index })
		this.openLibrary('transcript', id)
		const reference = this.getTranscript(id).find((entry) => entry.stepId === record.state.plan.steps[index].id)?.references[0]
		if (reference && getBoardReferenceTarget(this.agent.editor, reference)) {
			this.agent.editor.setCurrentPage(reference.pageId)
			this.showHighlight(reference)
		}
	}

	libraryControl(id: string, command: 'open' | 'replay' | 'resume' | 'ask', stepId?: string) {
		const record = this.selectLesson(id)
		const step = stepId ? record.state.plan.steps.findIndex((step) => step.id === stepId) : 0
		if (step < 0) throw new Error('This lesson step is not available.')
		if (this.agent.requests.isGenerating()) { this.deferredLibrary = { id, command, stepId }; return }
		if (command === 'replay') this.replayLesson(id, step)
		else if (command === 'resume') this.resumeLesson(id)
		else this.askAboutLesson(id, step)
	}

	getPreviewShapes() { return this.$previewShapes.get() }

	receiveProgress(update: LessonProgress) {
		const draft = this.getDraft()
		if (!draft || draft.status !== 'preparing' || draft.id !== update.planId ||
			update.stepOffset !== this.streamedSteps.length) return
		if (update.steps.length) {
			const steps = [...this.streamedSteps]
			for (const candidate of update.steps) {
				const parsed = TeachingPlanSchema.shape.steps.element.safeParse(candidate)
				if (!parsed.success || steps.length >= 24 || steps.some(step => step.id === parsed.data.id)) break
				steps.push(parsed.data)
			}
			this.streamedSteps = steps
			this.$previewShapes.set([])
			// A resumed turn must catch up before replacing a saved checkpoint.
			if (steps.length > draft.steps.length) this.$draft.set({ ...draft, steps })
			this.agent.voice.noteLessonProgress()
			return
		}
		if (draft.waitForStart || draft.steps.length || this.agent.editor.getCurrentPageShapeIds().size) return
		const shapes = [...this.getPreviewShapes()]
		for (const candidate of update.shapes) {
			if (shapes.length >= 100) break
			const result = FocusedGeoShape.safeParse(candidate)
			if (result.success && !shapes.some(shape => shape.shapeId === result.data.shapeId)) shapes.push(result.data)
		}
		if (shapes.length !== this.getPreviewShapes().length) this.$previewShapes.set(shapes)
	}

	captureDraft(raw: unknown) {
		const head = TeachingPlanSchema.pick({ id: true, title: true, strategy: true }).safeParse(raw)
		if (!head.success || !raw || typeof raw !== 'object' || !('steps' in raw) || !Array.isArray(raw.steps)) return
		const previous = this.getDraft()
		const available = raw.steps.length
		if (available === 0) {
			this.streamedSteps = []
			this.$previewShapes.set([])
		}
		if (previous?.id === head.data.id && previous.steps.length >= available) {
			if (previous.status !== 'preparing') this.$draft.set({ ...previous, status: 'preparing' })
			return
		}
		// The parser emits only structurally closed steps. Validate the prefix
		// before previewing it, even if it shares an ID with a paused draft.
		const steps: TeachingPlan['steps'] = []
		for (const candidate of raw.steps) {
			const step = TeachingPlanSchema.shape.steps.element.safeParse(candidate)
			if (!step.success) break
			steps.push(step.data)
		}
		const prompt = this.agent.chat.getHistory().findLast((item) => item.type === 'prompt' && item.promptSource === 'user')
		this.$draft.set({ ...head.data, steps: previous?.id === head.data.id && previous.steps.length > steps.length ? previous.steps : steps, status: 'preparing',
			waitForStart: this.agent.requests.getActiveRequest()?.planLesson || (previous?.id === head.data.id && previous.waitForStart),
			goal: previous?.id === head.data.id ? previous.goal : prompt?.type === 'prompt' ? prompt.agentFacingMessage : head.data.title })
		this.agent.voice.noteLessonProgress()
	}

	loadDraft(draft: TeachingDraft) {
		const parsed = TeachingPlanSchema.pick({ id: true, title: true, strategy: true }).safeParse(draft)
		if (!parsed.success || !Array.isArray(draft.steps)) return
		const steps = draft.steps.filter((step) => TeachingPlanSchema.shape.steps.element.safeParse(step).success)
		this.$draft.set({ ...parsed.data, steps, goal: typeof draft.goal === 'string' ? draft.goal : parsed.data.title, status: 'paused', waitForStart: draft.waitForStart === true })
	}

	resumeDraft() {
		const draft = this.getDraft()
		if (!draft) return
		this.agent.interrupt({ input: { source: 'user', planLesson: draft.waitForStart,
			message: `Continue preparing the saved lesson: ${draft.title}. Reuse its validated preparation checkpoint and finish the remaining steps.` } })
	}

	discardDraft() {
		const draft = this.getDraft()
		if (!draft) return
		if (draft.status === 'preparing') this.agent.cancel()
		this.$draft.set(null)
	}

	canRestart() {
		const state = this.getState()
		if (!state?.operationFrames) return false
		for (let stepIndex = 0; stepIndex <= state.stepIndex; stepIndex++) {
			const step = state.plan.steps[stepIndex]
			const count = stepIndex === state.stepIndex && state.phase === 'board' ? state.operationIndex : step.operations.length
			for (let index = 0; index < count; index++) if (!state.operationFrames[`${step.id}:${index}`]) return false
		}
		return true
	}

	restart() {
		const state = this.getState()
		if (!state || !this.canRestart() || this.agent.requests.isGenerating()) return
		this.agent.voice.cancelReply()
		this.pause()
		this.mutate(() => {
			this.agent.editor.updateShapes((state.ownedShapeIds ?? []).flatMap((id) => {
				const shape = this.agent.editor.getShape(id)
				return shape ? [{ id, type: shape.type, opacity: 0 }] : []
			}))
		})
		this.patch({ stepIndex: 0, operationIndex: 0, phase: 'board', status: 'paused', equations: {},
			shapeIdMap: state.initialShapeIdMap ?? {}, createdShapeIds: [], presentedSteps: [], highlight: null, error: undefined, narrationProgress: undefined, explainedSteps: [] })
		this.resume()
	}

	getReadAloud() { return this.$readAloud.get() || this.$narrator.get() !== null }

	/** Optional provider; the existing browser Read aloud setting is preserved. */
	setNarrator(narrator: LessonNarrator | null) {
		this.hold()
		this.$narrator.set(narrator)
	}

	loadState(state: TeachingState) {
		if (!TeachingPlanSchema.safeParse(state.plan).success) return
		if (!Number.isInteger(state.stepIndex) || state.stepIndex < 0 || state.stepIndex >= state.plan.steps.length) return
		this.$state.set({ ...state, status: state.status === 'complete' ? 'complete' : 'paused' })
	}

	start(plan: TeachingPlan, helpers: AgentHelpers) {
		const parsed = TeachingPlanSchema.parse(plan)
		const existing = this.getState()
		const waitForStart = this.agent.requests.getActiveRequest()?.planLesson === true
		// Re-emitting the same paused plan is a continuation, not a second set of drawings.
		if (existing && existing.status !== 'complete' && existing.plan.id === parsed.id && JSON.stringify(existing.plan) === JSON.stringify(parsed)) {
			if (!waitForStart) this.control('continue')
			return
		}
		if (new Set(parsed.steps.map((step) => step.id)).size !== parsed.steps.length) {
			throw new Error('Teaching step IDs must be unique.')
		}
		this.pause()
		this.archiveCurrent()
		this.$review.set(null)
		this.$draft.set(null)
		this.clearHighlight()
		const libraryId = crypto.randomUUID()
		const history = this.agent.chat.getHistory()
		const last = history.at(-1)
		const historyStart = last?.type === 'action' && !last.action.complete ? history.length - 1 : history.length
		this.$state.set({ plan: parsed, libraryId, pageId: this.agent.editor.getCurrentPageId(),
			offset: lessonOffset(this.agent.editor, parsed, helpers.offset), stepIndex: 0, operationIndex: 0,
			reviewAtEnd: waitForStart, status: waitForStart ? 'paused' : 'queued', phase: 'board', shapeIdMap: {}, createdShapeIds: [],
			equations: {}, highlight: null, presentedSteps: [], ownedShapeIds: [], operationFrames: {}, explainedSteps: [],
		})
		this.$library.update((records) => [{ id: libraryId, createdAt: Date.now(), historyStart, state: this.getState()!, transcript: [] }, ...records])
		this.$viewed.set(libraryId)
		if (!waitForStart && !this.agent.requests.isGenerating()) queueMicrotask(() => this.resume())
	}

	pause() {
		this.$previewShapes.set([])
		this.streamedSteps = []
		if (this.agent.requests.getActiveRequest()?.lessonReview) this.agent.requests.getCancelFn()?.()
		const draft = this.getDraft()
		if (draft?.status === 'preparing') this.$draft.set({ ...draft, status: 'paused' })
		this.deferredCommand = null
		this.deferredLibrary = null
		this.generation++
		this.stopSpeech()
		const state = this.getState()
		if (state && state.status !== 'complete') this.patch({ status: 'paused' })
	}

	stop() {
		this.pause()
		this.$draft.set(null)
		this.archiveCurrent()
		this.$review.set(null)
		this.clearHighlight()
		this.$state.set(null)
	}

	reset() { this.stop(); this.$library.set([]); this.$panel.set(null); this.$draft.set(null) }
	override dispose() {
		// Persistence already captured the lesson. Avoid cloning the board into
		// a library that is being discarded when switching chats.
		this.pause()
		this.clearHighlight()
		super.dispose()
	}

	setReadAloud(value: boolean) {
		this.$readAloud.set(value)
		if (!value) this.pause()
		else this.resume()
	}

	/** A temporary interruption retains any control already chosen for this request. */
	hold() {
		const command = this.deferredCommand
		const library = this.deferredLibrary
		this.pause()
		this.deferredCommand = command
		this.deferredLibrary = library
	}

	pauseForSpeechError(message: string) {
		this.hold()
		this.patch({ error: message })
	}

	control(command: 'pause' | 'resume' | 'next' | 'stop' | 'continue' | 'repeat' | 'restart') {
		if (command !== 'pause' && command !== 'stop' && this.agent.requests.isGenerating()) {
			this.deferredCommand = command
			return
		}
		this.executeControl(command)
	}

	private executeControl(command: 'pause' | 'resume' | 'next' | 'stop' | 'continue' | 'repeat' | 'restart') {
		const review = this.$review.get()
		if (review && command !== 'pause' && command !== 'stop') {
			this.replayLesson(review.lessonId, command === 'restart' ? 0 : review.stepIndex)
			return
		}
		if (command === 'continue') this.continueLesson()
		else if (command === 'repeat') {
			const state = this.getState()
			if (!state) return
			const stepId = state.plan.steps[state.stepIndex].id
			this.pause()
			this.patch({ narrationProgress: undefined, status: 'paused', phase: state.phase === 'done' ? 'narration' : state.phase,
				presentedSteps: state.presentedSteps.filter((id) => id !== stepId),
				explainedSteps: (state.explainedSteps ?? []).filter((id) => id !== stepId) })
			this.resume()
		} else this[command]()
	}

	private settleCheckpoint() {
		const state = this.getState()
		if (!state || this.getReviewContext() || this.getDraft()) return
		const step = state.plan.steps[state.stepIndex]
		// A spoken answer can interrupt narration after the question is already on screen.
		if (!step.question || (state.phase !== 'question' && state.phase !== 'narration')) return
		if (checkpointHistory(state, this.agent.chat.getHistory()).reviewed) {
			this.patch({ phase: 'done', status: 'ready', explainedSteps: [...new Set([...(state.explainedSteps ?? []), step.id])] })
		}
	}

	onRequestEnd() {
		const library = this.deferredLibrary
		this.deferredLibrary = null
		if (library) {
			this.deferredCommand = null
			try { this.libraryControl(library.id, library.command, library.stepId) }
			catch (error) { this.agent.onError(error) }
			return
		}
		const command = this.deferredCommand
		this.deferredCommand = null
		if (command) {
			try { this.executeControl(command) }
			catch (error) { this.agent.onError(error) }
		}
		else if (this.getState()?.status === 'queued') this.resume()
		else this.settleCheckpoint()
	}

	private continueLesson() {
		const review = this.$review.get()
		if (review) { this.replayLesson(review.lessonId, review.stepIndex); return }
		if (this.getDraft()) { this.resumeDraft(); return }
		const state = this.getState()
		if (!state) { this.resumeDraft(); return }
		if (state.status === 'complete') return
		const step = state.plan.steps[state.stepIndex]
		const explained = state.explainedSteps?.includes(step.id)
			|| state.phase === 'question' || state.status === 'ready' || state.status === 'waiting'
		if (explained) this.next()
		else this.resume()
	}

	resume() {
		const state = this.getState()
		if (!state || state.status === 'complete' || state.status === 'playing') return
		if (this.agent.requests.isGenerating()) return
		if (state.phase === 'done') { this.next(); return }
		void this.runCurrentStep()
	}

	next() {
		const state = this.getState()
		if (!state || state.status === 'playing' || this.agent.requests.isGenerating()) return
		if (state.phase === 'board') { this.resume(); return }
		if (state.stepIndex + 1 === state.plan.steps.length) {
			this.clearHighlight()
			this.patch({ status: 'complete', phase: 'done', highlight: null })
			return
		}
		this.patch({ stepIndex: state.stepIndex + 1, operationIndex: 0, phase: 'board', status: 'paused', highlight: null, narrationProgress: undefined })
		void this.runCurrentStep()
	}

	private patch(patch: Partial<TeachingState>) {
		this.$state.update((state) => state ? { ...state, ...patch } : null)
	}

	private async runCurrentStep() {
		const state = this.getState()
		if (!state) return
		if (!this.agent.editor.getPages().some((page) => page.id === state.pageId)) {
			this.patch({ status: 'error', error: 'The lesson’s board page was removed.' })
			return
		}
		const generation = ++this.generation
		const step = state.plan.steps[state.stepIndex]
		const helpers = new AgentHelpers(this.agent)
		helpers.offset = { ...state.offset }
		helpers.shapeIdMap = new Map(Object.entries(state.shapeIdMap))
		this.patch({ status: 'playing', error: undefined })
		try {
			this.agent.editor.setCurrentPage(state.pageId)
			let lastYield = performance.now()
			for (let index = state.narrationOnlyReplay ? step.operations.length : state.operationIndex; index < step.operations.length; index++) {
				if (generation !== this.generation) return
				if (performance.now() - lastYield >= 8) {
					await new Promise<void>((resolve) => setTimeout(resolve, 0))
					lastYield = performance.now()
					if (generation !== this.generation) return
				}
				const operation = step.operations[index]
				const frameKey = `${step.id}:${index}`
				const frame = this.getState()!.operationFrames?.[frameKey]
				if (frame) {
					this.mutate(() => this.restoreFrame(frame))
					helpers.shapeIdMap = new Map(Object.entries(frame.shapeIdMap))
					this.patch({ operationIndex: index + 1 })
					continue
				}
				let prepared: PreparedEquationRow | undefined
				if (operation.type === 'equation') prepared = await prepareEquationRow(operation.left, operation.right)
				else if (operation.type === 'balance-equation') {
					const equation = this.getState()!.equations[operation.equationId]
					if (!equation) throw new Error('Write the equation before transforming it.')
					const tokens = balancedTokens(equation, operation.operation, operation.operand)
					prepared = await prepareEquationRow(tokens.left, tokens.right)
				}
				if (generation !== this.generation) return
				const diff = this.mutate(() => this.perform(operation, helpers, prepared))
				const current = this.getState()!
				const addedIds = Object.values(diff.added).filter((record) => record.typeName === 'shape').map((record) => record.id as TLShapeId)
				const visibility: Record<string, number> = {}
				for (const id of addedIds) visibility[id] = this.agent.editor.getShape(id)!.opacity
				for (const [before, after] of Object.values(diff.updated)) {
					if (before.typeName === 'shape' && after.typeName === 'shape' && before.opacity !== after.opacity) visibility[after.id] = after.opacity
				}
				const shapeIdMap = Object.fromEntries(helpers.shapeIdMap)
				this.patch({ operationIndex: index + 1, shapeIdMap,
					ownedShapeIds: [...(current.ownedShapeIds ?? []), ...addedIds],
					operationFrames: { ...current.operationFrames, [frameKey]: {
						equations: current.equations, shapeIdMap, createdShapeIds: current.createdShapeIds,
						highlight: current.highlight, addedIds, visibility,
					} },
				})
				if (operation.type === 'draw') {
					const editor = this.agent.editor
					const measured = await prepareMathShapes(editor, addedIds)
					if (generation !== this.generation) return
					this.mutate(() => {
						applyMathMeasurements(editor, measured)
						const captions = addedIds.filter(id => ['text', 'math'].includes(editor.getShape(id)?.type ?? ''))
						if (!captions.length) return
						const occupied = visibleLabelBounds(editor, new Set(captions))
						for (const id of captions) {
							clearLessonText(editor, [id], occupied)
							const bounds = editor.getShapePageBounds(id)
							if (bounds) occupied.push(bounds)
						}
					})
				}
			}
			if (state.narrationOnlyReplay && state.sourceLessonId) {
				const original = this.getTranscript(state.sourceLessonId).find((entry) => entry.stepId === step.id)?.references[0]
				if (original) {
					const reference: SavedBoardReference = original.type === 'shapes' ? { ...original, pageId: state.pageId,
						shapeIds: original.shapeIds.map((id) => createShapeId(state.initialShapeIdMap?.[id.slice(6)] ?? id.slice(6))) } : { ...original, pageId: state.pageId }
					if (getBoardReferenceTarget(this.agent.editor, reference)) this.patch({ highlight: reference })
				}
			}
			const measured = await prepareMathShapes(this.agent.editor,
				this.getState()!.createdShapeIds.map((id) => createShapeId(id)))
			if (generation !== this.generation) return
			this.mutate(() => applyMathMeasurements(this.agent.editor, measured))
			const highlight = this.getState()?.highlight
			if (highlight) this.showHighlight(highlight)
			else this.clearHighlight()
			// Include camera and highlight updates in the paint barrier before narration.
			await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
			if (generation !== this.generation) return
			await this.reviewDiagram(step, generation)
			if (generation !== this.generation) return
			this.patch({ phase: 'narration' })
			const current = this.getState()!
			if (!current.presentedSteps.includes(step.id)) {
				const reference = current.highlight
				const label = reference?.label.trim() ?? ''
				// The lesson title can be longer than a chat link label, including in saved lessons.
				const shortLabel = label.length > BOARD_REFERENCE_LABEL_MAX_LENGTH
					? `${label.slice(0, BOARD_REFERENCE_LABEL_MAX_LENGTH - 1).replace(/[\uD800-\uDBFF]$/, '').trimEnd()}…`
					: label
				const parsed = reference && BoardReferenceSchema.safeParse(reference.type === 'shapes'
					? { type: 'shapes', label: shortLabel, shapeIds: reference.shapeIds.map((id) => id.slice(6)) }
					: { type: 'area', label: shortLabel, bounds: helpers.applyOffsetToBox(reference.bounds) })
				this.agent.actions.act({ _type: 'message', text: step.narration + (step.question ? `\n\n${step.question}` : ''),
					references: parsed?.success ? [parsed.data] : undefined, complete: true, time: 0 }, helpers)
				this.patch({ presentedSteps: [...current.presentedSteps, step.id] })
			}
			if (this.getReadAloud()) await this.speak(step.narration + (step.question ? ` ${step.question}` : ''))
			if (generation !== this.generation) return
			this.patch({ explainedSteps: [...new Set([...(this.getState()!.explainedSteps ?? []), step.id])] })
			if (step.question) {
				this.patch({ status: 'waiting', phase: 'question' })
			} else {
				this.patch({ status: 'ready' })
				if (this.getReadAloud()) this.next()
			}
		} catch (error) {
			if (generation !== this.generation) return
			this.stopSpeech()
			this.patch({ status: 'error', error: error instanceof Error ? error.message : 'Could not complete this teaching step.' })
		}
	}

	private async reviewDiagram(step: TeachingPlan['steps'][number], generation: number) {
		const state = this.getState()!
		const editor = this.agent.editor
		const review = diagramReview(state, id => !!editor.getShape(id)?.opacity)
		if (!review) return
		const bounds = editor.getShapesPageBounds(review.shapeIds)?.expandBy(48)
		if (!bounds) return
		const subject = state.reviewAtEnd ? `completed lesson "${state.plan.title}"` : `lesson step "${step.intent}"`
		await this.agent.prompt({
			source: 'self', bounds, contextItems: [{ type: 'area', source: 'agent', bounds }],
			lessonReview: { pageId: state.pageId, movableIds: review.movableIds },
			agentMessages: [`Inspect the rendered diagram for the ${subject}. Check label overlap, legibility and visual relationships. Move only misplaced parts from this list: ${review.movableIds.join(', ')}. Preserve intentional nesting such as particles inside a vessel. Return an empty actions array if the drawing reads clearly.`],
		})
		if (generation !== this.generation) return
		if (editor.getCurrentPageId() !== state.pageId) { this.pause(); return }
		this.patch({ reviewedDiagramSteps: review.reviewedSteps })
		if (state.highlight) this.showHighlight(state.highlight)
	}

	private mutate(fn: () => void) {
		this.agent.setIsActingOnEditor(true)
		try { return this.agent.editor.store.extractingChanges(() => { this.agent.editor.run(fn, { history: 'record', ignoreShapeLock: true }) }) }
		finally { this.agent.setIsActingOnEditor(false) }
	}

	private restoreFrame(frame: TeachingOperationFrame) {
		const editor = this.agent.editor
		if (frame.addedIds.some((id) => !editor.getShape(id))) throw new Error('A lesson drawing was removed. Its replay cannot continue.')
		editor.updateShapes(Object.entries(frame.visibility).flatMap(([id, opacity]) => {
			const shape = editor.getShape(id as TLShapeId)
			return shape ? [{ id: shape.id, type: shape.type, opacity }] : []
		}))
		this.patch({ equations: frame.equations, shapeIdMap: frame.shapeIdMap, createdShapeIds: frame.createdShapeIds, highlight: frame.highlight })
	}

	private perform(operation: TeachingOperation, helpers: AgentHelpers, prepared?: PreparedEquationRow) {
		const state = this.getState()!
		const editor = this.agent.editor
		switch (operation.type) {
			case 'draw': {
				const created = new Set(state.createdShapeIds)
				const util = this.agent.actions.getAgentActionUtil('create')
				for (const rawShape of operation.shapes) {
					if (rawShape._type === 'draw' || rawShape._type === 'unknown') throw new Error('Use supported diagram shapes in a teaching step.')
					const mapped = helpers.shapeIdMap.get(rawShape.shapeId) ?? rawShape.shapeId
					if (created.has(mapped) && editor.getShape(createShapeId(mapped))) continue
					const action = util.sanitizeAction({ _type: 'create', intent: state.plan.title,
						shape: structuredClone(rawShape), complete: true, time: 0 }, helpers)
					if (!action || action._type !== 'create' || !action.complete) throw new Error('Could not prepare a diagram shape.')
					util.applyAction(action, helpers)
					created.add(action.shape.shapeId)
				}
				const shapeIds = operation.shapes.map((shape) =>
					createShapeId(helpers.shapeIdMap.get(shape.shapeId) ?? shape.shapeId))
				this.patch({ createdShapeIds: [...created], highlight: { type: 'shapes', label: state.plan.title, pageId: state.pageId, shapeIds } })
				break
			}
			case 'equation': {
				const previous = state.equations[operation.equationId]
				const center = editor.getViewportPageBounds().center
				const x = previous?.x ?? (operation.x === undefined ? center.x : operation.x - state.offset.x)
				const y = previous?.nextY ?? (operation.y === undefined ? center.y : operation.y - state.offset.y)
				const equation = writeEquationRow(editor, state.plan.id, operation.equationId, operation.left, operation.right, x, y, prepared)
				this.patch({ equations: { ...state.equations, [operation.equationId]: equation } })
				this.setEquationHighlight(operation.equationId, Object.keys(equation.targets), state.plan.title)
				break
			}
			case 'balance-equation': {
				const previous = state.equations[operation.equationId]
				if (!previous) throw new Error('The equation must be written before it can be transformed.')
				const tokens = balancedTokens(previous, operation.operation, operation.operand)
				const equation = writeEquationRow(editor, state.plan.id, operation.equationId, tokens.left, tokens.right, previous.x, previous.nextY, prepared)
				this.patch({ equations: { ...state.equations, [operation.equationId]: equation } })
				this.setEquationHighlight(operation.equationId, ['left-operation', 'right-operation'], 'Same operation on both sides')
				break
			}
			case 'highlight': {
				const reference = saveBoardReferences(editor, [operation.target], helpers)[0]
				if (!reference) throw new Error('The highlighted diagram could not be found.')
				this.patch({ highlight: reference })
				break
			}
			case 'highlight-equation':
				this.setEquationHighlight(operation.equationId, operation.tokenIds, operation.label)
				break
			case 'reveal':
			case 'hide': {
				const ids = helpers.ensureShapeIdsExist(operation.shapeIds)
				if (ids.length !== operation.shapeIds.length) throw new Error('A diagram part is missing.')
				editor.updateShapes(ids.map((id) => {
					const shape = editor.getShape(createShapeId(id))!
					return { id: shape.id, type: shape.type, opacity: operation.type === 'hide' ? 0 : 1 }
				}))
				break
			}
		}
	}

	private setEquationHighlight(equationId: string, tokenIds: string[], label: string) {
		const state = this.getState()!
		const equation = state.equations[equationId]
		const shapeIds = tokenIds.map((id) => equation?.targets[id]).filter((id): id is TLShapeId => !!id)
		if (shapeIds.length !== tokenIds.length) throw new Error('An equation term could not be found.')
		this.patch({ highlight: { type: 'shapes', label, pageId: state.pageId, shapeIds } })
	}

	private showHighlight(reference: SavedBoardReference) {
		const editor = this.agent.editor
		const target = getBoardReferenceTarget(editor, reference)
		if (!target) throw new Error('The teaching target was removed from the board.')
		const focusControls = reference.type === 'shapes' && reference.shapeIds.length === 1
			&& editor.getShape(reference.shapeIds[0])?.type === 'interactive' && editor.getZoomLevel() < .8
		if (focusControls || !editor.getViewportPageBounds().includes(target.bounds)) {
			const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
			editor.zoomToBounds(target.bounds.clone().expandBy(focusControls ? 24 : 64), {
				...(reduceMotion ? { immediate: true } : { animation: { duration: 300 } }),
				inset: focusControls ? 16 : 40, targetZoom: focusControls ? 1 : Math.min(editor.getZoomLevel(), 1),
			})
		}
		this.agent.editor.overlays.getOverlayUtil<AgentHighlightOverlayUtil>('agent-highlight')
			.highlightReference(target.bounds, target.pageId, reference.label, null)
	}

	private clearHighlight() {
		if (this.agent.editor.isDisposed) return
		this.agent.editor.overlays.getOverlayUtil<AgentHighlightOverlayUtil>('agent-highlight').clearReferenceHighlight()
	}

	private speak(text: string): Promise<void> {
		const narrator = this.$narrator.get()
		if (narrator) {
			const state = this.getState()!
			const stepId = state.plan.steps[state.stepIndex].id
			const generation = this.generation
			return narrator.speak(text, {
				startOffset: state.narrationProgress?.stepId === stepId ? state.narrationProgress.offset : 0,
				onProgress: (offset) => { if (generation === this.generation) this.patch({ narrationProgress: { stepId, offset } }) },
			})
		}
		if (!('speechSynthesis' in window)) return Promise.reject(new Error('Read aloud is not supported in this browser. Turn it off to use Next step.'))
		return new Promise((resolve, reject) => {
			const utterance = new SpeechSynthesisUtterance(text)
			this.utterance = utterance
			this.finishSpeech = resolve
			utterance.rate = 0.9
			utterance.onend = () => { this.utterance = null; this.finishSpeech = null; resolve() }
			utterance.onerror = (event) => { this.utterance = null; this.finishSpeech = null; reject(new Error(`Read aloud stopped: ${event.error}`)) }
			window.speechSynthesis.speak(utterance)
		})
	}

	private stopSpeech() {
		this.$narrator.get()?.cancel()
		if (!this.utterance) return
		this.utterance.onend = null
		this.utterance.onerror = null
		this.utterance = null
		if ('speechSynthesis' in window) window.speechSynthesis.cancel()
		this.finishSpeech?.()
		this.finishSpeech = null
	}
}
