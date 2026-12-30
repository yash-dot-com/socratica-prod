import { spawn } from 'node:child_process'
import { tutorActivity } from './desktop-tutor.mjs'
import { createInterface } from 'node:readline'
import { desktopCliEnvironment, desktopSearchPath, findExecutable, listCodexMcp, openBrowser } from './desktop-discovery.mjs'

const disabled = [
	'shell_tool', 'unified_exec', 'apps', 'plugins', 'hooks', 'in_app_browser', 'multi_agent', 'memories', 'skill_mcp_dependency_install',
]

export function createDesktopCodex(cwd) {
	let session
	let active
	let stopping = false
	let generation = 0
	async function sessionForUser() {
		if (stopping) throw new Error('The Codex connection is closing.')
		const current = generation
		session ??= (async () => {
			const paths = await desktopSearchPath()
			const binary = await findExecutable('codex', paths)
			if (!binary) throw new Error('Codex CLI was not found on this computer.')
			const env = desktopCliEnvironment(paths)
			const servers = await listCodexMcp(binary, cwd, env).catch(() => {
				throw new Error('Socratica could not check the Codex MCP configuration. Check the installed CLI.')
			})
			const mcp = servers.map(({ name, transport }) => {
				if (transport?.type !== 'stdio' && transport?.type !== 'streamable_http') {
					throw new Error('Socratica could not safely disable a configured Codex MCP server.')
				}
				const endpoint = transport.type === 'stdio' ? 'command="/usr/bin/false"' : 'url="http://127.0.0.1:1"'
				return `${JSON.stringify(name)}={${endpoint},enabled=false}`
			})
			const args = ['app-server', '--stdio', '-c', 'web_search="disabled"',
				...disabled.flatMap(feature => ['--disable', feature]),
				'-c', `mcp_servers={${mcp.join(',')}}`]
			if (stopping || current !== generation) throw new Error('The Codex connection is closing.')
			const rpc = new CodexRpc(spawn(binary, args, { cwd, env, stdio: ['pipe', 'pipe', 'ignore'] }), () => {
				if (active === rpc) { active = undefined; session = undefined }
			})
			active = rpc
			try {
				await rpc.call('initialize', { clientInfo: { name: 'socratica', title: 'Socratica', version: '1.1.0' }, capabilities: null })
				rpc.write({ method: 'initialized' })
				return rpc
			} catch (error) { rpc.close(); throw error }
		})().catch(error => { if (current === generation) session = undefined; throw error })
		return session
	}
	return {
		async installed() { return Boolean(await findExecutable('codex', await desktopSearchPath())) },
		async account() {
			const rpc = await sessionForUser()
			const result = await rpc.call('account/read', { refreshToken: false })
			return { signedIn: Boolean(result?.account), usesChatGpt: result?.account?.type === 'chatgpt' }
		},
		async models() { return (await sessionForUser()).models() },
		async signIn() {
			const rpc = await sessionForUser()
			const result = await rpc.call('account/login/start', { type: 'chatgpt' })
			const url = new URL(result.authUrl)
			if (url.protocol !== 'https:' || url.hostname !== 'auth.openai.com' || url.username || url.password) {
				throw new Error('Codex did not return a supported OpenAI sign-in page.')
			}
			await openBrowser(url.href)
		},
		async tutor({ system, input, webSearch, codexModel }, signal, emit, source) {
			const rpc = await sessionForUser()
			signal.throwIfAborted()
			const { thread } = await rpc.call('thread/start', {
				...(codexModel && { model: codexModel }),
				cwd, approvalPolicy: 'never', sandbox: 'read-only', ephemeral: true,
				config: { web_search: webSearch === true ? 'live' : 'disabled' },
				baseInstructions: `${system}\n\nReturn only the JSON for Socratica's canvas and tutor. ${webSearch === true ? 'Use only web search.' : 'Do not use tools or run commands.'}`,
			})
			try { await rpc.turn(thread.id, input, signal, emit, webSearch === true ? source : undefined) }
			finally { void rpc.call('thread/unsubscribe', { threadId: thread.id }).catch(() => {}) }
		},
		disconnect() {
			generation++
			active?.close()
			active = session = undefined
		},
		close() { stopping = true; active?.close() },
	}
}

export class CodexRpc {
	#requests = new Map()
	#turns = new Map()
	#nextId = 0
	#closed = false

	constructor(child, ended = () => {}) {
		this.child = child
		const fail = () => {
			if (this.#closed) return
			this.#closed = true
			const error = new Error('The Codex connection ended. Open Local connections to reconnect.')
			for (const request of this.#requests.values()) request.reject(error)
			for (const turn of this.#turns.values()) turn.reject(error)
			ended()
		}
		child.on('exit', fail)
		child.on('error', fail)
		child.stdin.on('error', fail)
		createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', (line) => {
			let message
			try { message = JSON.parse(line) } catch { return }
			if (message.method && message.id !== undefined) {
				// The tutor never grants permission requests from the CLI.
				this.write({ id: message.id, error: { code: -32601, message: 'Tools are unavailable in the tutor.' } })
			} else if (message.id !== undefined) {
				const request = this.#requests.get(message.id)
				if (message.error) request?.reject(new Error('Codex rejected the request. Check its account or update the installed CLI.'))
				else request?.resolve(message.result)
			} else if (message.params?.threadId) {
				this.#turns.get(message.params.threadId)?.receive(message)
			}
		})
	}

	write(message) { if (!this.#closed) this.child.stdin.write(JSON.stringify(message) + '\n') }
	close() { this.child.stdin.end(); this.child.kill() }

	call(method, params) {
		if (this.#closed) return Promise.reject(new Error('Codex disconnected.'))
		const id = ++this.#nextId
		return new Promise((resolve, reject) => {
			const starting = method === 'thread/start' || method === 'turn/start'
			const timer = setTimeout(() => finish(reject, new Error('Codex did not respond.')), starting ? 60_000 : 9000)
			const finish = (callback, value) => { clearTimeout(timer); this.#requests.delete(id); callback(value) }
			this.#requests.set(id, { resolve: value => finish(resolve, value), reject: error => finish(reject, error) })
			this.write({ id, method, params })
		})
	}

	async models() {
		const models = new Map()
		const cursors = new Set()
		let cursor = null
		do {
			const page = await this.call('model/list', { cursor, includeHidden: false })
			for (const item of page.data) {
				if (item.hidden || typeof item.model !== 'string' || !item.model) continue
				models.set(item.model, { id: item.model, label: item.displayName || item.model })
			}
			cursor = page.nextCursor
			if (cursor && cursors.has(cursor)) throw new Error('Could not finish loading Codex models.')
			cursors.add(cursor)
		} while (cursor)
		return [...models.values()]
	}

	async turn(threadId, input, signal, emit, source) {
		let turnId
		let started = false
		let rendered = false
		const finalItems = new Set()
		let resolve, reject
		const completion = new Promise((success, failure) => { resolve = success; reject = failure })
		void completion.catch(() => {}) // A cancellation can precede the turn/start response.
		const activity = tutorActivity(signal)
		let stopped = false
		const interrupt = () => {
			if (turnId) void this.call('turn/interrupt', { threadId, turnId }).catch(() => {})
		}
		const cancel = () => {
			if (stopped) return
			stopped = true
			interrupt()
			reject(signal.aborted ? signal.reason : new Error('Codex timed out after five minutes without progress. Try again.'))
		}
		this.#turns.set(threadId, { reject, receive({ method, params }) {
			if (stopped || (turnId && params.turnId && params.turnId !== turnId)) return
			if (method?.startsWith('item/') || method === 'turn/started' || method === 'thread/tokenUsage/updated') activity.progress()
			if (source && method === 'item/completed' && params.item.type === 'webSearch') {
				for (const item of [params.item.action, ...(params.item.results ?? [])]) {
					if (typeof item?.url === 'string') source({ url: item.url, title: item.title })
				}
			}
			if (method === 'item/started' && params.item.type === 'agentMessage' && params.item.phase !== 'commentary') finalItems.add(params.item.id)
			if (method === 'item/agentMessage/delta' && finalItems.has(params.itemId) && typeof params.delta === 'string') {
				started = true
				emit(params.delta)
			}
			if (method === 'item/completed' && params.item.type === 'agentMessage' && params.item.phase !== 'commentary') {
				if (!started && typeof params.item.text === 'string') emit(params.item.text)
				rendered = true
			}
			if (method === 'turn/completed') {
				if (params.turn.status === 'completed' && rendered) resolve()
				else reject(new Error('Codex did not finish the reply. Check its sign-in or usage limits and try again.'))
			}
		} })
		activity.signal.addEventListener('abort', cancel, { once: true })
		try {
			signal.throwIfAborted()
			const result = await this.call('turn/start', { threadId, input })
			turnId = result.turn.id
			if (stopped) interrupt()
			else activity.progress()
			await completion
		} finally {
			activity.dispose()
			activity.signal.removeEventListener('abort', cancel)
			this.#turns.delete(threadId)
		}
	}
}
