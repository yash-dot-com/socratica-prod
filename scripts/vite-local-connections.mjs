import { parseEnv } from 'node:util'
import { desktopSearchPath, mcpEntries, normalizeMcpServer } from './desktop-discovery.mjs'
import { runLocalMcp } from './local-mcp.mjs'
import { isObject, readObject, readOptional } from './desktop-settings.mjs'

const HOST = '127.0.0.1:17437'
const SETTINGS = new URL('../.socratica-mcp.json', import.meta.url)
const KEYS = new URL('../.dev.vars', import.meta.url)
const serverError = 'Could not read the MCP configuration. Check that the configuration file contains valid JSON, then refresh servers.'
export const desktopDevOrigin = 'http://' + HOST
export function localConnections({ codex, claude, antigravity, tutor, cliConnections } = {}) {
	const middleware = createLocalConnections({
		origin: desktopDevOrigin,
		getKeys: readDevKeys,
		cliConnections,
		getServers: readServers,
		codex,
		claude,
		antigravity,
	})
	return {
		name: 'socratica-local-connections',
		configureServer(server) {
			server.middlewares.use((req, res, next) => {
				if (req.url?.split('?')[0] === '/stream' && (req.headers.host !== HOST || req.headers.origin !== desktopDevOrigin)) {
					res.writeHead(403).end('Open this connection from Socratica.')
					return
				}
				next()
			})
			if (tutor) server.middlewares.use(tutor)
			server.middlewares.use(middleware)
			server.httpServer?.once('close', () => codex?.close())
		},
		configurePreviewServer(server) { server.middlewares.use(middleware) },
	}
}

export async function readDevKeys() { return parseEnv(await readOptional(KEYS)) }

export function createLocalConnections({ origin, getKeys, getServers, saveKey, addServer, codex, claude, antigravity, cliConnections }) {
	const host = new URL(origin).host
	let running = false
	return async (req, res, next) => {
		if (!req.url?.startsWith('/api/local-connections/')) { next(); return }
		const reply = (status, value) => {
			res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
			res.end(JSON.stringify(value))
		}
		if (req.socket.remoteAddress !== '127.0.0.1' || req.headers.host !== host || req.headers['x-socratica-local'] !== '1'
			|| req.headers['sec-fetch-site'] === 'cross-site' || (req.headers.origin && req.headers.origin !== origin)) {
			reply(403, { error: 'Open connections from the local Socratica workspace.' })
			return
		}
		if (req.method === 'GET' && ['/api/local-connections/status', '/api/local-connections/status?quick=1'].includes(req.url)) {
			try {
				const quick = req.url.endsWith('?quick=1')
				const [servers, hasCodex, hasClaude, hasAntigravity, vars, cliStatus] = await Promise.all([
					quick ? {} : Promise.resolve().then(getServers).catch(() => null),
					codex?.installed(), claude?.installed(), antigravity?.installed(), getKeys(), cliConnections?.read(),
				])
				const speech = { sarvam: !!vars.SARVAM_API_KEY, gnani: !!vars.GNANI_API_KEY }
				const selectedSpeech = new Set([vars.VOICE_STT_PROVIDER ?? 'sarvam', vars.VOICE_TTS_PROVIDER ?? 'sarvam'])
				const missingSpeech = [...selectedSpeech].filter((provider) => (provider === 'sarvam' || provider === 'gnani') && !speech[provider])
				reply(200, { servers: Object.keys(servers ?? {}), serverError: servers === null ? serverError : undefined,
					cliConnections: cliStatus, canSaveKeys: !!saveKey, canAddServers: !!addServer,
					localTutors: { codex: !!codex, claude: !!claude, hasCodex: !!hasCodex, hasClaude: !!hasClaude,
						...(antigravity && { antigravity: true, hasAntigravity: !!hasAntigravity }) },
					providers: { anthropic: !!vars.ANTHROPIC_API_KEY, google: !!vars.GOOGLE_API_KEY, openai: !!vars.OPENAI_API_KEY },
					speech, missingSpeech })
			} catch { reply(422, { error: 'Socratica could not read its local connection settings.' }) }
			return
		}
		if (codex && req.method === 'GET' && req.url === '/api/local-connections/codex') {
			try { reply(200, await codex.account()) }
			catch (cause) { reply(422, { error: cause instanceof Error ? cause.message : 'Could not open Codex.' }) }
			return
		}
		if (codex && cliConnections && req.url === '/api/local-connections/codex/models' &&
			(req.method === 'GET' || (req.method === 'POST' && req.headers.origin === origin))) {
			try {
				if ((await cliConnections.read()).codex === false) return reply(403, { error: 'Connect Codex first.' })
				if (req.method === 'GET') return reply(200, await codex.models())
				const { model } = await readRequest(req)
				if (model !== null && !(await codex.models()).some(item => item.id === model)) {
					return reply(422, { error: 'Choose an available Codex model.' })
				}
				reply(200, await cliConnections.setCodexModel(model))
			} catch { reply(422, { error: 'Could not update Codex models. Check your Codex connection and try again.' }) }
			return
		}
		if (codex && req.method === 'POST' && req.url === '/api/local-connections/codex/sign-in' && req.headers.origin === origin) {
			try { await codex.signIn(); reply(200, { opened: true }) }
			catch { reply(422, { error: 'Could not open sign-in. Run codex login in Terminal, then select Check sign-in.' }) }
			return
		}
		if (cliConnections && req.method === 'POST' && req.url === '/api/local-connections/cli' && req.headers.origin === origin) {
			try {
				const { provider, connected } = await readRequest(req)
				const status = await cliConnections.set(provider, connected)
				if (provider === 'codex' && !connected) codex?.disconnect?.()
				reply(200, status)
			} catch (cause) { reply(422, { error: cause instanceof Error ? cause.message : 'Could not update the CLI connection.' }) }
			return
		}
		if (saveKey && req.method === 'POST' && req.url === '/api/local-connections/keys' && req.headers.origin === origin) {
			try {
				const { provider, key } = await readRequest(req)
				await saveKey(provider, key)
				reply(200, { saved: true })
			} catch (cause) { reply(422, { error: cause instanceof Error ? cause.message : 'Could not save the API key.' }) }
			return
		}
		if (addServer && req.method === 'POST' && req.url === '/api/local-connections/servers' && req.headers.origin === origin) {
			try { reply(200, { name: await addServer(await readRequest(req)) }) }
			catch (cause) { reply(422, { error: cause instanceof Error ? cause.message : 'Could not add the MCP server.' }) }
			return
		}
		if (req.method !== 'POST' || req.url !== '/api/local-connections/mcp' || req.headers.origin !== origin) {
			reply(405, { error: 'This connection action is not available.' })
			return
		}
		if (running) { reply(409, { error: 'Wait for the current MCP request to finish.' }); return }
		running = true
		const controller = new AbortController()
		res.on('close', () => controller.abort())
		try {
			const body = await readRequest(req)
			if (typeof body.server !== 'string' || !body.server) throw new Error('Choose a configured MCP server.')
			const servers = await Promise.resolve().then(() => getServers(body.server)).catch(() => { throw new Error(serverError) })
			const server = Object.hasOwn(servers, body.server) && servers[body.server]
			if (!server) throw new Error('Choose a configured MCP server.')
			if (body.action === 'list') {
				const result = await runLocalMcp(server, 'tools/list', {}, controller.signal)
				reply(200, { tools: Array.isArray(result?.tools) ? result.tools : [], hasMore: !!result?.nextCursor })
			} else if (body.action === 'call' && typeof body.tool === 'string' && isObject(body.args)) {
				const result = await runLocalMcp(server, 'tools/call', { name: body.tool, arguments: body.args }, controller.signal)
				if (result?.isError === true) throw new Error('The tool reported an error. Check its arguments and the server’s own setup.')
				reply(200, { result })
			} else throw new Error('Choose a tool and enter a JSON object for its arguments.')
		} catch (error) {
			if (!controller.signal.aborted) reply(422, { error: error instanceof Error ? error.message : 'MCP request failed.' })
		} finally { running = false }
	}
}

async function readServers(selected) {
	const [settings, paths] = await Promise.all([readObject(SETTINGS), desktopSearchPath()])
	const targets = mcpEntries(settings).filter(([name]) => selected === undefined || name === selected)
	const entries = await Promise.all(targets.map(async ([name, config]) => [name, await normalizeMcpServer(config, paths)]))
	return Object.fromEntries(entries.filter(([, server]) => server))
}

export async function readRequest(req, limit = 32 * 1024) {
	if (req.headers['content-type'] !== 'application/json') throw new Error('Expected a JSON request.')
	const chunks = []
	let size = 0
	for await (const chunk of req) {
		size += chunk.length
		if (size > limit) throw new Error('The local request is too large.')
		chunks.push(chunk)
	}
	let value
	try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')) }
	catch { throw new Error('Expected a valid JSON request.') }
	if (!isObject(value)) throw new Error('Expected a JSON object.')
	return value
}
