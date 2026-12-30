import { Editor, RecordsDiff, reverseRecordsDiff, structuredClone, TLRecord } from 'tldraw'
import { convertTldrawShapeToFocusedShape } from '../../shared/format/convertTldrawShapeToFocusedShape'
import { AgentModelName } from '../../shared/models'
import { AgentAction } from '../../shared/types/AgentAction'
import type { LessonProgress } from '../../shared/types/LessonProgress'
import { AgentInput } from '../../shared/types/AgentInput'
import { AgentPrompt, BaseAgentPrompt } from '../../shared/types/AgentPrompt'
import { AgentRequest } from '../../shared/types/AgentRequest'
import { ChatHistoryItem, ChatHistoryPromptItem, type ChatHistoryWebSearchItem } from '../../shared/types/ChatHistoryItem'
import { ContextItem } from '../../shared/types/ContextItem'
import { PromptPart } from '../../shared/types/PromptPart'
import { Streaming } from '../../shared/types/Streaming'
import { TodoItem } from '../../shared/types/TodoItem'
import { AgentHelpers } from '../AgentHelpers'
import { getModeNode } from '../modes/AgentModeChart'
import { AgentModeType } from '../modes/AgentModeDefinitions'
import { getPromptPartUtilsRecord, PromptPartUtil } from '../parts/PromptPartUtil'
import { AgentActionManager } from './managers/AgentActionManager'
import { AgentChatManager } from './managers/AgentChatManager'
import { AgentChatOriginManager } from './managers/AgentChatOriginManager'
import { AgentContextManager } from './managers/AgentContextManager'
import { AgentDrawingManager } from './managers/AgentDrawingManager'
import { AgentDebugFlags, AgentDebugManager } from './managers/AgentDebugManager'
import { AgentLintManager } from './managers/AgentLintManager'
import { AgentModelNameManager } from './managers/AgentModelNameManager'
import { AgentModeManager } from './managers/AgentModeManager'
import { AgentRequestManager } from './managers/AgentRequestManager'
import { AgentTodoManager } from './managers/AgentTodoManager'
import { AgentVoiceManager } from './managers/AgentVoiceManager'
import { AgentTeachingManager } from './managers/AgentTeachingManager'
import type { SavedLesson, TeachingDraft, TeachingState } from '../../shared/types/Teaching'
import { AgentUserActionTracker } from './managers/AgentUserActionTracker'

/**
 * The persisted state of an agent.
 * Used for saving and loading agent state.
 */
export interface PersistedAgentState {
	chatHistory?: ChatHistoryItem[]
	chatOrigin?: { x: number; y: number }
	todoList?: TodoItem[]
	contextItems?: ContextItem[]
	modelName?: AgentModelName
	debugFlags?: AgentDebugFlags
	teaching?: TeachingState
	teachingDraft?: TeachingDraft
	lessonLibrary?: SavedLesson[]
}

export interface TldrawAgentOptions {
	/** The editor to associate the agent with. */
	editor: Editor
	/** A key used to differentiate the agent from other agents. */
	id: string
	/** A callback for when an error occurs. */
	onError: (e: any) => void
}

/**
 * An agent that can be prompted to edit the canvas.
 * Access the agent via `useAgent()` hook from TldrawAgentAppProvider,
 * or via `AgentAppAgentsManager.getAgent(editor)`.
 *
 * @example
 * ```tsx
 * const agent = useAgent()
 * agent.prompt('Draw a snowman')
 * ```
 */
export class TldrawAgent {
	/** The editor associated with this agent. */
	editor: Editor

	/** An id to differentiate the agent from other agents. */
	id: string

	/** A callback for when an error occurs. */
	onError: (e: any) => void

	// ==================== Managers ====================

	/** The action manager associated with this agent. */
	actions: AgentActionManager

	/** The chat manager associated with this agent. */
	chat: AgentChatManager

	/** The chat origin manager associated with this agent. */
	chatOrigin: AgentChatOriginManager

	/** The context manager associated with this agent. */
	context: AgentContextManager

	/** The debug manager associated with this agent. */
	debug: AgentDebugManager

	/** The lint manager associated with this agent. */
	lints: AgentLintManager
	drawing: AgentDrawingManager

	/** The mode manager associated with this agent. */
	mode: AgentModeManager

	/** The model name manager associated with this agent. */
	modelName: AgentModelNameManager

	/** The request manager associated with this agent. */
	requests: AgentRequestManager

	/** The todo manager associated with this agent. */
	todos: AgentTodoManager
	teaching: AgentTeachingManager
	voice: AgentVoiceManager

	/** The user action tracker associated with this agent. */
	userAction: AgentUserActionTracker

	// ==================== Prompt Part Utils ====================

	/**
	 * A record of the agent's prompt part util instances.
	 * Used by the `getPromptPartUtil` method.
	 */
	promptPartUtils: Record<PromptPart['type'], PromptPartUtil<PromptPart>>

	/**
	 * Get a prompt part util for a specific part type.
	 *
	 * @param type - The type of part to get the util for.
	 * @returns The part util.
	 */
	getPromptPartUtil(type: PromptPart['type']) {
		return this.promptPartUtils[type]
	}

	/**
	 * Create a new tldraw agent.
	 */
	constructor({ editor, id, onError }: TldrawAgentOptions) {
		this.editor = editor
		this.id = id
		this.onError = onError

		// Initialize managers
		// Note: mode must be initialized before actions, since actions depends on mode
		this.mode = new AgentModeManager(this)
		this.actions = new AgentActionManager(this)
		this.chat = new AgentChatManager(this)
		this.chatOrigin = new AgentChatOriginManager(this)
		this.context = new AgentContextManager(this)
		this.debug = new AgentDebugManager(this)
		this.lints = new AgentLintManager(this)
		this.drawing = new AgentDrawingManager(this)
		this.modelName = new AgentModelNameManager(this)
		this.requests = new AgentRequestManager(this)
		this.todos = new AgentTodoManager(this)
		this.teaching = new AgentTeachingManager(this)
		this.voice = new AgentVoiceManager(this)
		this.userAction = new AgentUserActionTracker(this)

		// Note: Agent registration is handled by AgentAppAgentsManager.createAgent()

		// Initialize prompt part utils
		this.promptPartUtils = getPromptPartUtilsRecord(this)

		// Start recording user actions
		this.userAction.startRecording()
	}

	// ==================== State Persistence ====================

	/**
	 * Serialize the agent's state to a plain object for persistence.
	 * This is called by the app-level persistence manager to save agent state.
	 */
	serializeState(): PersistedAgentState {
		return {
			chatHistory: this.chat.getHistory(),
			chatOrigin: this.chatOrigin.getOrigin(),
			todoList: this.todos.getTodos(),
			contextItems: this.context.getItems(),
			modelName: this.modelName.getModelName(),
			debugFlags: this.debug.getDebugFlags(),
			teaching: this.teaching.getState() ?? undefined,
			teachingDraft: this.teaching.getDraft() ?? undefined,
			lessonLibrary: this.teaching.getLibrary(),
		}
	}

	/**
	 * Load previously persisted state into the agent.
	 * This is called by the app-level persistence manager to restore agent state.
	 *
	 * @param state - The persisted state to load.
	 */
	loadState(state: PersistedAgentState) {
		if (state.teaching) this.teaching.loadState(state.teaching)
		if (state.teachingDraft) this.teaching.loadDraft(state.teachingDraft)
		if (state.chatHistory) {
			this.chat.setHistory(state.chatHistory)
		}
		if (state.chatOrigin) {
			this.chatOrigin.setOrigin(state.chatOrigin)
		}
		if (state.todoList) {
			this.todos.setTodos(state.todoList)
		}
		if (state.contextItems) {
			this.context.setItems(state.contextItems)
		}
		if (state.modelName) {
			this.modelName.setModelName(state.modelName)
		}
		if (state.debugFlags) {
			this.debug.setDebugFlags(state.debugFlags)
		}
		this.teaching.loadLibrary(state.lessonLibrary ?? [])
	}

	/**
	 * Dispose of the agent by cancelling requests and stopping listeners.
	 */
	dispose() {
		this.cancel()
		this.userAction.dispose()

		// Dispose all managers
		this.actions.dispose()
		this.chat.dispose()
		this.chatOrigin.dispose()
		this.context.dispose()
		this.debug.dispose()
		this.lints.dispose()
		this.mode.dispose()
		this.modelName.dispose()
		this.requests.dispose()
		this.todos.dispose()
		this.voice.dispose()
		this.teaching.dispose()

		// Note: Agent removal from registry is handled by AgentAppAgentsManager.deleteAgent()
	}

	/**
	 * Whether the agent is currently acting on the editor or not.
	 * This flag is used to prevent agent actions from being recorded as user actions.
	 *
	 * Do not use this to check if the agent is currently working on a request. Use `isGenerating` instead.
	 */
	private isActingOnEditor = false

	/**
	 * Get whether the agent is currently acting on the editor.
	 * @returns true if the agent is currently acting, false otherwise.
	 */
	getIsActingOnEditor(): boolean {
		return this.isActingOnEditor
	}

	/**
	 * Set whether the agent is currently acting on the editor.
	 * @param value - true if the agent is acting, false otherwise.
	 */
	setIsActingOnEditor(value: boolean): void {
		this.isActingOnEditor = value
	}

	// ==================== Request Handling ====================

	/**
	 * Get a full prompt based on a request.
	 *
	 * @param request - The request to use for the prompt.
	 * @param helpers - The helpers to use.
	 * @returns The fully assembled prompt.
	 */
	async preparePrompt(request: AgentRequest, helpers: AgentHelpers): Promise<AgentPrompt> {
		const { promptPartUtils } = this
		const transformedParts: PromptPart[] = []

		// Get available prompt part types from the current mode
		const modeDefinition = this.mode.getCurrentModeDefinition()
		if (!modeDefinition.active) {
			throw new Error(
				`Fairy is not in an active mode so can't act right now. Current mode: ${modeDefinition.type}`
			)
		}

		const availablePromptPartTypes = modeDefinition.parts
		let lastYield = performance.now()

		for (const promptPartType of availablePromptPartTypes) {
			if (performance.now() - lastYield >= 8) {
				await new Promise<void>((resolve) => setTimeout(resolve, 0))
				lastYield = performance.now()
			}
			if (this.editor.isDisposed) throw new DOMException('Editor closed.', 'AbortError')
			const util = promptPartUtils[promptPartType]
			if (!util) throw new Error(`Prompt part util not found for part type: ${promptPartType}`)
			// Only viewport and context helpers transform coordinates. Avoid cloning
			// all selected shapes and attachments for every prompt part.
			const part = await util.getPart({ ...request, bounds: { ...request.bounds } }, helpers)
			if (!part) continue
			transformedParts.push(part)
		}

		const prompt = Object.fromEntries(transformedParts.map((part) => [part.type, part])) as AgentPrompt
		if (request.lessonReview && prompt.mode) prompt.mode = { ...prompt.mode, actionTypes: ['think', 'move'] }
		else if (request.planLesson && prompt.mode) prompt.mode = { ...prompt.mode, actionTypes: ['think', 'message', 'teach'] }
		return prompt
	}

	/**
	 * Prompt the agent to edit the canvas.
	 *
	 * @example
	 * ```tsx
	 * const agent = useAgent()
	 * agent.prompt('Draw a cat')
	 * ```
	 *
	 * ```tsx
	 * agent.prompt({
	 *   message: 'Draw a cat in this area',
	 *   bounds: {
	 *     x: 0,
	 *     y: 0,
	 *     w: 300,
	 *     h: 400,
	 *   },
	 * })
	 * ```
	 *
	 * @returns A promise for when the agent has finished its work.
	 */
	async prompt(input: AgentInput, { nested = false }: { nested?: boolean } = {}) {
		if (this.requests.isGenerating() && !nested) {
			throw new Error('Agent is already prompting. Please wait for the current prompt to finish.')
		}

		if (this.isActingOnEditor) {
			throw new Error(
				"Agent is already acting. It's illegal to prompt an agent during an action. Please use schedule instead."
			)
		}

		this.requests.setIsPrompting(true)

		const request = this.requests.getFullRequestFromInput(input)
		if (request.source === 'user') {
			this.teaching.pause()
			if (request.planLesson) this.drawing.reset()
			else this.drawing.begin()
		}
		const voiceTurn = !request.lessonReview && this.voice.getState().active
			? (request.source === 'user' ? this.voice.beginAgentTurn((request.userMessages.length ? request.userMessages : request.agentMessages).join('\n')) : this.voice.getTurnVersion()) : null
		const startingNode = this.mode.getCurrentModeNode()
		startingNode.onPromptStart?.(this, request)

		// Submit the request to the agent.
		try {
			await this.request(request)
		} catch (e) {
			// A failed inspection/model call must end the chain, not retry unfinished todos forever.
			this.cancel()
			this.requests.setIsPrompting(false)
			this.requests.setCancelFn(null)
			this.voice.onRequestError()
			this.onError(e)
			return
		}

		let modeChanged = true
		while (!this.requests.getScheduledRequest() && modeChanged) {
			modeChanged = false
			const currentModeType = this.mode.getCurrentModeType()
			const currentModeNode = this.mode.getCurrentModeNode()
			currentModeNode.onPromptEnd?.(this, request) // in case onPromptEnd switches modes
			const newModeType = this.mode.getCurrentModeType()
			if (newModeType !== currentModeType) {
				modeChanged = true
			}
		}

		// If there's still no scheduled request, quit
		const scheduledRequest = this.requests.getScheduledRequest()
		const eventualModeType = this.mode.getCurrentModeType()
		const eventualModeDefinition = this.mode.getCurrentModeDefinition()
		if (!scheduledRequest) {
			if (eventualModeDefinition.active) {
				throw new Error(
					`Agent is not allowed to become inactive during the active mode: ${eventualModeType}`
				)
			}
			this.drawing.finish()
			this.requests.setIsPrompting(false)
			this.requests.setCancelFn(null)
			if (!request.lessonReview && (voiceTurn === null || await this.voice.finishReply(voiceTurn))) this.teaching.onRequestEnd()
			return
		}

		// If there *is* a scheduled request...
		// Add the scheduled request to chat history
		const resolvedData = await Promise.all(scheduledRequest.data)
		this.chat.push({
			type: 'continuation',
			data: resolvedData,
		})

		// Handle the scheduled request and clear it
		this.requests.clearScheduledRequest()
		await this.prompt(scheduledRequest, { nested: true })
	}

	/**
	 * Send a single request to the agent and handle its response.
	 *
	 * Note: This method does not chain multiple requests together. For a full
	 * agentic system, use the `prompt` method.
	 *
	 * Most developers will not want to use this method directly. It's mostly
	 * used internally by the `prompt` method, but can also be useful for
	 * carrying out evals.
	 *
	 * @param input - The input to form the request from.
	 * @returns A promise for when the request is complete and a cancel function
	 * to abort the request.
	 */
	async request(input: AgentInput) {
		const request = this.requests.getFullRequestFromInput(input)

		// Interrupt any currently active request
		if (this.requests.getActiveRequest() !== null) {
			this.cancel()
		}
		this.requests.setActiveRequest(request)

		// Call an external helper function to request the agent
		const { promise, cancel } = this.requestAgentActions(request)

		this.requests.setCancelFn(cancel)

		const results = await promise
		this.requests.clearActiveRequest()

		return results
	}

	/**
	 * Schedule further work for the agent to do after this request has finished.
	 * What you schedule will get merged with the currently scheduled request, if there is one.
	 *
	 * @example
	 * ```tsx
	 * // Add an instruction
	 * agent.schedule('Add more detail.')
	 * ```
	 *
	 * @example
	 * ```tsx
	 * // Move the viewport
	 * agent.schedule({
	 *  bounds: { x: 0, y: 0, w: 100, h: 100 },
	 * })
	 * ```
	 *
	 * @example
	 * ```tsx
	 * // Add data to the request
	 * agent.schedule({ data: [value] })
	 * ```
	 */
	schedule(input: AgentInput) {
		const scheduledRequest = this.requests.getScheduledRequest()

		// If there's no request scheduled yet, schedule one
		if (!scheduledRequest) {
			this._schedule(input)
			return
		}

		const newRequest = this.requests.getPartialRequestFromInput(input)

		this._schedule({
			// Append to properties where possible
			agentMessages: [...scheduledRequest.agentMessages, ...(newRequest.agentMessages ?? [])],
			userMessages: [...scheduledRequest.userMessages, ...(newRequest.userMessages ?? [])],
			data: [...scheduledRequest.data, ...(newRequest.data ?? [])],

			// Override specific properties
			bounds: newRequest.bounds ?? scheduledRequest.bounds,
			contextItems: [...scheduledRequest.contextItems, ...(newRequest.contextItems ?? [])],
			selectedShapes: newRequest.selectedShapes ?? scheduledRequest.selectedShapes,
			source: newRequest.source ?? scheduledRequest.source ?? 'self',
		})
	}

	/**
	 * Manually override what the agent should do next.
	 *
	 * @example
	 * ```tsx
	 * agent.setScheduledRequest('Add more detail.')
	 * ```
	 *
	 * @example
	 * ```tsx
	 * agent.setScheduledRequest({
	 *  message: 'Add more detail to this area.',
	 *  bounds: { x: 0, y: 0, w: 100, h: 100 },
	 * })
	 * ```
	 *
	 * @example
	 * ```tsx
	 * // Cancel the scheduled request
	 * agent.setScheduledRequest(null)
	 * ```
	 *
	 * @param input - What to set the scheduled request to, or null to cancel
	 * the scheduled request.
	 */
	private _schedule(input: AgentInput | null) {
		if (input === null) {
			this.requests.clearScheduledRequest()
			return
		}

		const partialRequest = this.requests.getPartialRequestFromInput(input)
		partialRequest.source = partialRequest.source ?? 'self' // when scheduling, we want the default source to be 'self' if none is provided
		const request = this.requests.getFullRequestFromInput(partialRequest)

		const isCurrentlyActive = this.requests.isGenerating()

		if (isCurrentlyActive) {
			this.requests.setScheduledRequest(request)
		} else {
			this.prompt(request)
		}
	}

	/**
	 * Interrupt the agent and set their mode.
	 * Optionally, schedule a request.
	 */
	interrupt({ input, mode }: { input: AgentInput | null; mode?: AgentModeType }) {
		const fromUser = input && this.requests.getPartialRequestFromInput(input).source === 'user'
		if (this.voice.getState().active) {
			if (fromUser) this.voice.supersedeRequest()
			else this.voice.cancelReply()
		}
		if (fromUser) this.teaching.pause()
		this.requests.cancel()
		if (mode) {
			this.mode.setMode(mode)
		}
		if (input !== null) {
			this.schedule(input)
		}
	}

	// ==================== Cancel & Reset ====================

	/**
	 * Cancel the agent's current prompt, if one is active.
	 */
	cancel() {
		this.drawing.reset()
		if (this.voice.getState().active) this.voice.supersedeRequest()
		this.teaching.pause()
		const activeRequest = this.requests.getActiveRequest()

		if (activeRequest) {
			const modeType = this.mode.getCurrentModeType()
			const modeNode = getModeNode(modeType)
			modeNode.onPromptCancel?.(this, activeRequest)

			const newModeDefinition = this.mode.getCurrentModeDefinition()
			if (newModeDefinition.active) {
				throw new Error(
					`Agent is not allowed to become inactive during the active mode: ${this.mode.getCurrentModeType()}`
				)
			}
		}

		this.requests.cancel()
	}

	/**
	 * Reset the agent's chat and memory.
	 * Cancel the current request if there's one active.
	 */
	reset() {
		this.cancel()

		// Reset all managers
		this.actions.reset()
		this.chat.reset()
		this.chatOrigin.reset()
		this.context.reset()
		this.lints.reset()
		this.mode.reset()
		this.requests.reset()
		this.todos.reset()
		this.voice.reset()
		this.teaching.reset()
		this.userAction.reset()
	}

	// ==================== Request Helpers ====================

	/**
	 * Send a request to the agent and handle its response.
	 *
	 * This is a helper function that is used internally by the agent.
	 */
	private requestAgentActions(request: AgentRequest) {
		const { editor } = this
		const lessonContext = request.source === 'user' ? this.teaching.getQuestionContext() : null

		// Add user prompt to chat history
		const promptHistoryItem: ChatHistoryPromptItem = {
			type: 'prompt',
			promptSource: request.source,
			agentFacingMessage: request.agentMessages.join('\n'),
			userFacingMessage: request.userMessages.length > 0 ? request.userMessages.join('\n') : null,
			...(request.webSearch ? { webSearch: true } : {}),
			...(request.planLesson ? { planLesson: true } : {}),
			...(request.attachmentLabels?.length ? { attachments: [...request.attachmentLabels] } : {}),
			contextItems: structuredClone(request.contextItems),
			...(lessonContext ? { lesson: { recordId: lessonContext.record.id, stepId: lessonContext.record.state.plan.steps[lessonContext.stepIndex].id } } : {}),
			selectedShapes: request.selectedShapes ?? this.editor
				.getSelectedShapes()
				.map((shape) => convertTldrawShapeToFocusedShape(this.editor, structuredClone(shape))),
		}
		this.chat.push(promptHistoryItem)

		let cancelled = false
		const controller = new AbortController()
		const signal = controller.signal
		const helpers = new AgentHelpers(this)

		const modeDefinition = this.mode.getCurrentModeDefinition()
		if (!modeDefinition.active) {
			this.cancel()
			throw new Error(
				`Agent is not in an active mode so cannot take actions. Current mode: ${modeDefinition.type}`
			)
		}

		const requestPromise = (async () => {
			let incompleteDiff: RecordsDiff<TLRecord> | null = null
			const actionPromises: Promise<void>[] = []
			const revertPreview = () => {
				if (!incompleteDiff) return
				editor.store.applyDiff(reverseRecordsDiff(incompleteDiff))
				incompleteDiff = null
			}
			try {
				const prompt = await this.preparePrompt(request, helpers)
				const availableActions = prompt.mode?.actionTypes ?? modeDefinition.actions
				if (cancelled) return
				let lastYield = performance.now()
				let lastPartial = -Infinity
				for await (const action of this.streamAgentActions({ prompt, signal })) {
					if (cancelled) break
					if (request.lessonReview && editor.getCurrentPageId() !== request.lessonReview.pageId) break
					if ('result' in action) {
						this.chat.push(action)
						continue
					}
					// Keep the board still while a spoken turn is forming; the final turn owns cancellation.
					while (this.voice.isInputPending() && !cancelled) await new Promise<void>((resolve) => setTimeout(resolve, 25))
					if (cancelled) break
					if (!request.lessonReview) this.voice.onAgentAction()
					// Buffered SSE can deliver many actions without a network await. Give input a turn.
					if (performance.now() - lastYield >= 8) {
						await new Promise<void>((resolve) => setTimeout(resolve, 0))
						lastYield = performance.now()
						if (cancelled) break
					}
					if ('type' in action && action.type === 'lesson-progress') {
						if (!request.lessonReview && availableActions.includes('teach')) this.teaching.receiveProgress(action)
						continue
					}
					// Preview partial JSON at most ~30fps; every complete action still runs in order.
					if (!action.complete) {
						if (action._type !== 'teach' && performance.now() - lastPartial < 32) continue
						lastPartial = performance.now()
					}

					// Set acting flag BEFORE editor.run so user action tracker ignores all changes
					// including diff reverts that happen before act() is called
					this.setIsActingOnEditor(true)
					try {
						editor.run(
							() => {
								const actionUtilType = this.actions.getAgentActionUtilType(action._type)
								const actionUtil = this.actions.getAgentActionUtil(action._type)

								// If the action is not in the mode's available actions, skip it
								if (!availableActions.includes(actionUtilType)) {
									return
								}

								if (request.lessonReview && action._type === 'move' &&
									(!action.complete || !request.lessonReview.movableIds.includes(action.shapeId))) return

								// If there was a diff from an incomplete action, revert it so that we can reapply the action
								// This must happen BEFORE sanitize so we're working with clean state
								revertPreview()

								// Sanitize the agent's action
								const transformedAction = actionUtil.sanitizeAction(action, helpers)
								if (!transformedAction) {
									return
								}

								// Apply the action to the app and editor
								const { diff, promise } = this.actions.act(transformedAction, helpers)

								if (promise) {
									actionPromises.push(promise)
								}

								// Only committed edits participate in lint checks and
								// unlocking on mode exit. A cancelled preview stays reversible.
								if (transformedAction.complete) {
									this.lints.trackShapesFromDiff(diff)
									this.drawing.changed(diff)
									this.debug.logCompletedAction(transformedAction)
								} else {
									incompleteDiff = diff
								}
							},
							{
								ignoreShapeLock: true,
								history: 'ignore',
							}
						)
					} finally {
						this.setIsActingOnEditor(false)
					}
				}
				await Promise.all(actionPromises)
			} catch (e) {
				if (cancelled || signal.aborted || e === 'Cancelled by user' || (e instanceof Error && e.name === 'AbortError')) {
					return
				}
				throw e
			} finally {
				// A cancelled stream has no next action to remove its locked
				// preview. Never rewind a record the user has since changed.
				const pending = incompleteDiff as RecordsDiff<TLRecord> | null
				if (pending && !editor.isDisposed && Object.keys(pending.added).length &&
					!Object.keys(pending.updated).length && !Object.keys(pending.removed).length &&
					Object.values(pending.added).every(record => editor.store.get(record.id) === record)) {
					this.setIsActingOnEditor(true)
					try {
						editor.run(revertPreview, { ignoreShapeLock: true, history: 'ignore' })
						this.chat.update(items => items.filter(item => item.type !== 'action' || item.diff !== pending))
					} finally { this.setIsActingOnEditor(false) }
				}
			}
		})()

		const cancel = () => {
			cancelled = true
			controller.abort('Cancelled by user')
		}

		return { promise: requestPromise, cancel }
	}

	/**
	 * Stream a response from the model.
	 * Act on the model's events as they come in.
	 *
	 * This is a helper function that is used internally by the agent.
	 */
	private async *streamAgentActions({
		prompt,
		signal,
	}: {
		prompt: BaseAgentPrompt
		signal: AbortSignal
	}): AsyncGenerator<Streaming<AgentAction> | ChatHistoryWebSearchItem | LessonProgress> {
		const res = await fetch('/stream', {
			method: 'POST',
			body: JSON.stringify(prompt),
			headers: {
				'Content-Type': 'application/json',
				'X-Socratica-Lesson': this.requests.getActiveRequest()?.planLesson ||
					this.editor.getCurrentPageShapeIds().size ? 'steps' : 'delta',
			},
			signal,
		})

		if (!res.ok) throw new Error(`The tutor request failed (HTTP ${res.status}).`)
		if (!res.body) {
			throw Error('No body in response')
		}

		const reader = res.body.getReader()
		const decoder = new TextDecoder()
		let buffer = ''

		try {
			while (true) {
				const { value, done } = await reader.read()
				if (done) break

				buffer += decoder.decode(value, { stream: true })
				const actions = buffer.split('\n\n')
				buffer = actions.pop() || ''

				for (const action of actions) {
					const match = action.match(/^data: (.+)$/m)
					if (match) {
						try {
							const data = JSON.parse(match[1])

							// If the response contains an error, throw it
							if ('error' in data) {
								throw new Error(data.error)
							}

							yield data as Streaming<AgentAction> | ChatHistoryWebSearchItem | LessonProgress
						} catch (err: any) {
							throw new Error(err.message)
						}
					}
				}
			}
		} finally {
			reader.releaseLock()
		}
	}
}
