import { atom, createShapeId, structuredClone, type TLShapeId } from 'tldraw'
import { TeachingPlanSchema, type TeachingPlan, type TeachingState, type TeachingOperation, type TeachingDraft, type TeachingOperationFrame } from '../../../shared/types/Teaching'
import { BoardReferenceSchema, type SavedBoardReference } from '../../../shared/types/BoardReference'
import { AgentHelpers } from '../../AgentHelpers'
import { getBoardReferenceTarget, saveBoardReferences } from '../../boardReferences'
import { AgentHighlightOverlayUtil } from '../../overlays/AgentHighlightOverlayUtil'
import { balancedTokens, writeEquationRow, prepareEquationRow, type PreparedEquationRow } from '../../teaching/equations'
import { prepareMathShapes, applyMathMeasurements } from '../../math/prepareMathShapes'
import type { LessonNarrator } from '../../../shared/types/Voice'
import { BaseAgentManager } from './BaseAgentManager'

export class AgentTeachingManager extends BaseAgentManager {
	private $state = atom<TeachingState | null>('teaching state', null)
	private $draft = atom<TeachingDraft | null>('lesson preparation checkpoint', null)
	private $outline = atom<string | null>('expanded lesson outline', null)
	private $readAloud = atom('teaching read aloud', false)
	private $narrator = atom<LessonNarrator | null>('lesson voice narrator', null)
	private generation = 0
	private utterance: SpeechSynthesisUtterance | null = null
	private finishSpeech: (() => void) | null = null
	private deferredCommand: 'resume' | 'next' | 'continue' | 'repeat' | 'restart' | null = null

	getState() { return this.$state.get() }
	getDraft() { return this.$draft.get() }
	getOpenOutline() { return this.$outline.get() }
	setOpenOutline(id: string | null) { this.$outline.set(id) }

	captureDraft(raw: unknown) {
		const head = TeachingPlanSchema.pick({ id: true, title: true, strategy: true }).safeParse(raw)
		if (!head.success || !raw || typeof raw !== 'object' || !('steps' in raw) || !Array.isArray(raw.steps)) return
		const previous = this.getDraft()
		const available = Math.max(0, raw.steps.length - 1)
		if (previous?.id === head.data.id && previous.steps.length >= available) {
			if (previous.status !== 'preparing') this.$draft.set({ ...previous, status: 'preparing' })
			return
		}
		const steps: TeachingPlan['steps'] = []
		// The last array member may still be streaming, even if its prefix parses.
		for (const candidate of raw.steps.slice(0, -1)) {
			const step = TeachingPlanSchema.shape.steps.element.safeParse(candidate)
			if (!step.success) break
			steps.push(step.data)
		}
		const prompt = this.agent.chat.getHistory().findLast((item) => item.type === 'prompt' && item.promptSource === 'user')
		this.$draft.set({ ...head.data, steps: previous?.id === head.data.id && previous.steps.length > steps.length ? previous.steps : steps, status: 'preparing',
			goal: previous?.id === head.data.id ? previous.goal : prompt?.type === 'prompt' ? prompt.agentFacingMessage : head.data.title })
		this.agent.voice.noteLessonProgress()
	}

	loadDraft(draft: TeachingDraft) {
		const parsed = TeachingPlanSchema.pick({ id: true, title: true, strategy: true }).safeParse(draft)
		if (!parsed.success || !Array.isArray(draft.steps)) return
		const steps = draft.steps.filter((step) => TeachingPlanSchema.shape.steps.element.safeParse(step).success)
		this.$draft.set({ ...parsed.data, steps, goal: typeof draft.goal === 'string' ? draft.goal : parsed.data.title, status: 'paused' })
	}

	resumeDraft() {
		const draft = this.getDraft()
		if (!draft) return
		this.agent.interrupt({ input: { source: 'user', message: `Continue preparing the saved lesson: ${draft.title}. Reuse its validated preparation checkpoint and finish the remaining steps.` } })
	}

	discardDraft() {
		this.agent.cancel()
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
			shapeIdMap: {}, createdShapeIds: [], presentedSteps: [], highlight: null, error: undefined, narrationProgress: undefined, explainedSteps: [] })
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
		// Re-emitting the same paused plan is a continuation, not a second set of drawings.
		if (existing && existing.status !== 'complete' && existing.plan.id === parsed.id && JSON.stringify(existing.plan) === JSON.stringify(parsed)) {
			this.control('continue')
			return
		}
		if (new Set(parsed.steps.map((step) => step.id)).size !== parsed.steps.length) {
			throw new Error('Teaching step IDs must be unique.')
		}
		this.pause()
		this.$draft.set(null)
		this.clearHighlight()
		this.$state.set({ plan: parsed, pageId: this.agent.editor.getCurrentPageId(),
			offset: { ...helpers.offset }, stepIndex: 0, operationIndex: 0,
			status: 'queued', phase: 'board', shapeIdMap: {}, createdShapeIds: [],
			equations: {}, highlight: null, presentedSteps: [], ownedShapeIds: [], operationFrames: {}, explainedSteps: [],
		})
		if (!this.agent.requests.isGenerating()) queueMicrotask(() => this.resume())
	}

	pause() {
		const draft = this.getDraft()
		if (draft?.status === 'preparing') this.$draft.set({ ...draft, status: 'paused' })
		this.deferredCommand = null
		this.generation++
		this.stopSpeech()
		const state = this.getState()
		if (state && state.status !== 'complete') this.patch({ status: 'paused' })
	}

	stop() {
		this.pause()
		this.$draft.set(null)
		this.clearHighlight()
		this.$state.set(null)
	}

	reset() { this.stop(); this.$draft.set(null); this.$outline.set(null) }
	override dispose() { this.stop(); super.dispose() }

	setReadAloud(value: boolean) {
		this.$readAloud.set(value)
		if (!value) this.pause()
		else this.resume()
	}

	/** A temporary interruption retains any control already chosen for this request. */
	hold() {
		const command = this.deferredCommand
		this.pause()
		this.deferredCommand = command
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
		if (command === 'continue') this.continueLesson()
		else if (command === 'repeat') {
			const state = this.getState()
			if (!state) return
			const stepId = state.plan.steps[state.stepIndex].id
			this.pause()
			this.patch({ narrationProgress: undefined, status: 'paused', phase: state.phase === 'done' ? 'narration' : state.phase,
				explainedSteps: (state.explainedSteps ?? []).filter((id) => id !== stepId) })
			this.resume()
		} else this[command]()
	}

	onRequestEnd() {
		const command = this.deferredCommand
		this.deferredCommand = null
		if (command) this.executeControl(command)
		else if (this.getState()?.status === 'queued') this.resume()
	}

	private continueLesson() {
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
			this.clearHighlight()
			let lastYield = performance.now()
			for (let index = state.operationIndex; index < step.operations.length; index++) {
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
			}
			const measured = await prepareMathShapes(this.agent.editor,
				this.getState()!.createdShapeIds.map((id) => createShapeId(id)))
			if (generation !== this.generation) return
			this.mutate(() => applyMathMeasurements(this.agent.editor, measured))
			const highlight = this.getState()?.highlight
			if (highlight) this.showHighlight(highlight)
			// Include camera and highlight updates in the paint barrier before narration.
			await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
			if (generation !== this.generation) return
			this.patch({ phase: 'narration' })
			const current = this.getState()!
			if (!current.presentedSteps.includes(step.id)) {
				const reference = current.highlight
				const references = reference ? [BoardReferenceSchema.parse(reference.type === 'shapes'
					? { type: 'shapes', label: reference.label, shapeIds: reference.shapeIds.map((id) => id.slice(6)) }
					: { type: 'area', label: reference.label, bounds: helpers.applyOffsetToBox(reference.bounds) })] : undefined
				this.agent.actions.act({ _type: 'message', text: step.narration + (step.question ? `\n\n${step.question}` : ''),
					references, complete: true, time: 0 }, helpers)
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
				for (const rawShape of operation.shapes) {
					if (rawShape._type === 'draw' || rawShape._type === 'unknown') throw new Error('Use supported diagram shapes in a teaching step.')
					const mapped = helpers.shapeIdMap.get(rawShape.shapeId) ?? rawShape.shapeId
					if (this.getState()!.createdShapeIds.includes(mapped) && editor.getShape(createShapeId(mapped))) continue
					const util = this.agent.actions.getAgentActionUtil('create')
					const action = util.sanitizeAction({ _type: 'create', intent: state.plan.title,
						shape: structuredClone(rawShape), complete: true, time: 0 }, helpers)
					if (!action || action._type !== 'create' || !action.complete) throw new Error('Could not prepare a diagram shape.')
					util.applyAction(action, helpers)
					const id = action.shape.shapeId
					this.patch({ createdShapeIds: [...this.getState()!.createdShapeIds, id], shapeIdMap: Object.fromEntries(helpers.shapeIdMap) })
				}
				const shapeIds = operation.shapes.map((shape) =>
					createShapeId(helpers.shapeIdMap.get(shape.shapeId) ?? shape.shapeId))
				this.patch({ highlight: { type: 'shapes', label: state.plan.title, pageId: state.pageId, shapeIds } })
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
		const target = getBoardReferenceTarget(this.agent.editor, reference)
		if (!target) throw new Error('The teaching target was removed from the board.')
		if (!this.agent.editor.getViewportPageBounds().includes(target.bounds)) {
			this.agent.editor.zoomToBounds(target.bounds.clone().expandBy(64), {
				immediate: true, inset: 40, targetZoom: Math.min(this.agent.editor.getZoomLevel(), 1),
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
