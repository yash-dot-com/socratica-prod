import { squashRecordDiffs, type RecordsDiff, type TLRecord, type TLShapeId } from 'tldraw'
import { BaseAgentManager } from './BaseAgentManager'

/**
 * Tracks user actions on the canvas for an agent.
 * This allows the agent to be aware of changes the user makes between prompts.
 */
export class AgentUserActionTracker extends BaseAgentManager {
	// Only the net board changes reach the next prompt. Coalesce drag and pen
	// events immediately instead of retaining every intermediate shape.
	private changes = new Map<TLShapeId, RecordsDiff<TLRecord>>()

	private track(id: TLShapeId, change: RecordsDiff<TLRecord>) {
		const previous = this.changes.get(id)
		this.changes.set(id, previous ? squashRecordDiffs([previous, change]) : change)
	}

	/**
	 * A function that stops recording user actions.
	 */
	private stopRecordingFn: (() => void) | null = null

	/**
	 * Reset the user action tracker to its initial state.
	 * Clears the action history but does not stop recording.
	 */
	reset(): void {
		this.clearHistory()
	}

	/**
	 * Start recording user actions.
	 * Sets up listeners for create, delete, and change events.
	 * @returns A cleanup function to stop recording user actions.
	 */
	startRecording() {
		const { editor } = this.agent
		const cleanUpCreate = editor.sideEffects.registerAfterCreateHandler(
			'shape',
			(shape, source) => {
				if (source !== 'user') return
				if (this.agent.getIsActingOnEditor()) return
				const change = {
					added: { [shape.id]: shape },
					updated: {},
					removed: {},
				}
				this.track(shape.id, change)
				return
			}
		)

		const cleanUpDelete = editor.sideEffects.registerAfterDeleteHandler(
			'shape',
			(shape, source) => {
				if (source !== 'user') return
				if (this.agent.getIsActingOnEditor()) return
				const change = {
					added: {},
					updated: {},
					removed: { [shape.id]: shape },
				}
				this.track(shape.id, change)
				return
			}
		)

		const cleanUpChange = editor.sideEffects.registerAfterChangeHandler(
			'shape',
			(prev, next, source) => {
				if (source !== 'user') return
				if (this.agent.getIsActingOnEditor()) return
				const change: RecordsDiff<TLRecord> = {
					added: {},
					updated: { [prev.id]: [prev, next] },
					removed: {},
				}
				this.track(prev.id, change)
				return
			}
		)

		const cleanUp = () => {
			cleanUpCreate()
			cleanUpDelete()
			cleanUpChange()
		}

		this.stopRecordingFn = cleanUp
		return cleanUp
	}

	/**
	 * Stop recording user actions.
	 * Cleans up event listeners but preserves the action history.
	 */
	stopRecording() {
		this.stopRecordingFn?.()
		this.stopRecordingFn = null
	}

	/**
	 * Clear the user action history.
	 * Does not affect recording status.
	 */
	clearHistory() {
		this.changes.clear()
	}

	/**
	 * Get the current user action history.
	 * @returns An array of record diffs representing user changes.
	 */
	getHistory() {
		return [...this.changes.values()]
	}

	/**
	 * Dispose of the tracker by stopping recording.
	 * Called automatically during manager cleanup.
	 */
	override dispose() {
		this.stopRecording()
		super.dispose()
	}
}
