import { react } from 'tldraw'
import { PersistedAgentState, TldrawAgent } from '../TldrawAgent'
import { BaseAgentAppManager } from './BaseAgentAppManager'

/**
 * The key prefix used for localStorage persistence.
 */
const STORAGE_PREFIX = 'tldraw-agent-app'

/**
 * The persisted state for the entire app.
 * Contains state for all agents.
 */
export interface PersistedAppState {
	agents: Record<string, PersistedAgentState>
}

/**
 * Manager for app-level state persistence.
 *
 * Coordinates loading and saving agent state to localStorage.
 * Calls agent-level serializeState() and loadState() methods
 * to handle the actual state serialization/deserialization.
 */
export class AgentAppPersistenceManager extends BaseAgentAppManager {
	/**
	 * Whether we're currently loading state to prevent premature saves.
	 */
	private isLoadingState = false
	private loadError: unknown = null
	private saveErrorReported = false
	private lastSaved: PersistedAppState | null = null
	private saveTimer: ReturnType<typeof setTimeout> | null = null

	/**
	 * Cleanup function for the agents list watcher.
	 */
	private agentsListCleanup: (() => void) | null = null

	/**
	 * Cleanup functions for per-agent state watchers, keyed by agent ID.
	 */
	private agentWatcherCleanupFns = new Map<string, () => void>()

	/**
	 * Check if state is currently being loaded.
	 */
	getIsLoadingState(): boolean {
		return this.isLoadingState
	}

	/**
	 * Serialize the current app state for persistence.
	 */
	serializeState(): PersistedAppState {
		const agents = this.app.agents.getAgents()

		return {
			agents: agents.reduce(
				(acc, agent) => {
					acc[agent.id] = agent.serializeState()
					return acc
				},
				{} as Record<string, PersistedAgentState>
			),
		}
	}

	/**
	 * Load app state from localStorage.
	 * Call this after the app is initialized.
	 * Creates agents for all persisted agent IDs that don't already exist.
	 */
	loadState() {
		this.isLoadingState = true

		try {
			const appState = this.loadValue<PersistedAppState>('state')
			if (!appState) {
				this.isLoadingState = false
				return
			}

			// Create agents for all persisted IDs (createAgent returns existing if already exists)
			for (const agentId of Object.keys(appState.agents)) {
				this.app.agents.createAgent(agentId)
			}

			// Load state for each agent
			const agents = this.app.agents.getAgents()
			agents.forEach((agent) => {
				const agentState = appState.agents[agent.id]
				if (agentState) {
					agent.loadState(agentState)
				}
			})
		} catch (e) {
			this.loadError = e
			this.app.options.onError(new Error('Could not load the saved conversation. Its stored data has been preserved.'))
		} finally {
			this.isLoadingState = false
		}
	}

	/**
	 * Start auto-saving app state changes.
	 * Call this after loadState() to avoid saving during load.
	 * Reactively watches the agents list and all agent state.
	 */
	startAutoSave() {
		const flush = () => this.saveState()
		window.addEventListener('pagehide', flush)
		const onVisibility = () => { if (document.visibilityState === 'hidden') flush() }
		document.addEventListener('visibilitychange', onVisibility)
		this.disposables.add(() => {
			window.removeEventListener('pagehide', flush)
			document.removeEventListener('visibilitychange', onVisibility)
		})
		// Watch for changes to the agents list and set up per-agent watchers
		this.agentsListCleanup = react('agents list', () => {
			const agents = this.app.agents.getAgents()
			const currentAgentIds = new Set(agents.map((a) => a.id))

			// Set up watchers for new agents
			for (const agent of agents) {
				if (!this.agentWatcherCleanupFns.has(agent.id)) {
					const cleanup = this.createAgentStateWatcher(agent)
					this.agentWatcherCleanupFns.set(agent.id, cleanup)
				}
			}

			// Clean up watchers for removed agents
			for (const id of this.agentWatcherCleanupFns.keys()) {
				if (!currentAgentIds.has(id)) {
					const cleanup = this.agentWatcherCleanupFns.get(id)
					if (cleanup) {
						cleanup()
					}
					this.agentWatcherCleanupFns.delete(id)
				}
			}

			// Save when agent list changes (if not loading)
			if (!this.isLoadingState) {
				this.scheduleSave()
			}
		})
	}

	/**
	 * Create a reactive watcher for a single agent's state.
	 */
	private createAgentStateWatcher(agent: TldrawAgent): () => void {
		return react(`${agent.id} state`, () => {
			// Access reactive state to trigger on changes
			agent.chat.getHistory()
			agent.chatOrigin.getOrigin()
			agent.todos.getTodos()
			agent.context.getItems()
			agent.modelName.getModelName()
			agent.debug.getDebugFlags()
			agent.teaching.getState()
			agent.teaching.getDraft()
			agent.teaching.getLibrary()

			// Save if not currently loading
			if (!this.isLoadingState) {
				this.scheduleSave()
			}
		})
	}

	/**
	 * Save the current app state to localStorage.
	 */
	/** Save synchronously before navigating away. Failures must block navigation. */
	flush() {
		if (this.saveTimer !== null) clearTimeout(this.saveTimer)
		this.saveTimer = null
		if (this.loadError) throw new Error('The saved conversation could not be loaded. Reload before switching chats.')
		if (this.isLoadingState || this.app.agents.getAgents().length === 0) return
		// Snapshot fields come from immutable atoms. Navigation followed by
		// disposal should not stringify the same transcript twice.
		const state = this.serializeState()
		const previous = this.lastSaved?.agents
		if (previous && Object.keys(previous).length === Object.keys(state.agents).length &&
			Object.entries(state.agents).every(([id, agent]) => {
				const saved = previous[id]
				return saved && (Object.keys(agent) as (keyof PersistedAgentState)[]).every(key => agent[key] === saved[key])
			})) return
		this.saveValue('state', state)
		this.lastSaved = state
	}

	/** Coalesce token/step updates; persistence never runs inside reactive reads. */
	private scheduleSave() {
		if (this.saveTimer !== null || this.isLoadingState || this.loadError) return
		this.saveTimer = setTimeout(() => {
			this.saveTimer = null
			this.saveState()
		}, 750)
	}

	private saveState() {
		if (this.loadError) return
		try {
			this.flush()
			this.saveErrorReported = false
		} catch (error) {
			if (!this.saveErrorReported) this.app.options.onError(new Error('Could not save this conversation. Browser storage may be full or unavailable.'))
			this.saveErrorReported = true
		}
	}

	/**
	 * Stop auto-saving and clean up watchers.
	 */
	stopAutoSave() {
		if (this.saveTimer !== null) clearTimeout(this.saveTimer)
		this.saveTimer = null
		if (this.agentsListCleanup) {
			this.agentsListCleanup()
			this.agentsListCleanup = null
		}
		for (const cleanup of this.agentWatcherCleanupFns.values()) {
			cleanup()
		}
		this.agentWatcherCleanupFns.clear()
	}

	/**
	 * Reset the manager to its initial state.
	 */
	reset() {
		this.stopAutoSave()
		this.lastSaved = null
		this.isLoadingState = false
	}

	/**
	 * Dispose of the persistence manager.
	 */
	override dispose() {
		this.saveState()
		this.stopAutoSave()
		super.dispose()
	}

	// --- Helper methods ---

	/**
	 * Load a value from localStorage.
	 */
	private loadValue<T>(key: string): T | null {
		const fullKey = `${this.app.options.persistenceKey ?? STORAGE_PREFIX}:${key}`
		const stored = globalThis.localStorage.getItem(fullKey)
		if (stored === null) return null
		const value = JSON.parse(stored)
		if (!value || typeof value.agents !== 'object' || !value.agents || Array.isArray(value.agents)) {
			throw new Error('Invalid saved conversation')
		}
		return value as T
	}

	private saveValue<T>(key: string, value: T): void {
		const fullKey = `${this.app.options.persistenceKey ?? STORAGE_PREFIX}:${key}`
		globalThis.localStorage.setItem(fullKey, JSON.stringify(value))
	}
}
