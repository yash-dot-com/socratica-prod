import { parseEnv } from 'node:util'
import { runLocalMcp } from './local-mcp.mjs'
import { isObject, readOptional } from './desktop-settings.mjs'

const HOST = '127.0.0.1:17437'
const SETTINGS = new URL('../.socratica-mcp.json', import.meta.url)
const KEYS = new URL('../.dev.vars', import.meta.url)
export function localConnections() {
	const middleware = createLocalConnections({
		origin: 'http://' + HOST,
		getKeys: async () => parseEnv(await readOptional(KEYS)),
		getServers: readServers,
	})
	return {
		name: 'socratica-local-connections',
		configureServer(server) { server.middlewares.use(middleware) },
		configurePreviewServer(server) { server.middlewares.use(middleware) },
	}
}

export function createLocalConnections({ origin, getKeys, getServers, saveKey, addServer, codex }) {
	const host = new URL(origin).host
	let running = false
	return async (req, res, next) => {
		if (!req.url?.startsWith('/api/local-connections/')) { next(); return }
		const reply = (status, value) => {
			res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
			res.end(JSON.stringify(value))
		}
		if (req.socket.remoteAddress !== '127.0.0.1' || req.headers.host !== host || req.headers['x-socratica-local'] !== '1'
			|| (req.headers.origin && req.headers.origin !== origin)) {
			reply(403, { error: 'Open connections from the local Socratica workspace.' })
			return
		}
		if (req.method === 'GET' && ['/api/local-connections/status', '/api/local-connections/status?quick=1'].includes(req.url)) {
			try {
				const servers = req.url.endsWith('?quick=1') ? {} : await getServers()
				const vars = await getKeys()
				const speech = { sarvam: !!vars.SARVAM_API_KEY, gnani: !!vars.GNANI_API_KEY }
				const selectedSpeech = new Set([vars.VOICE_STT_PROVIDER ?? 'sarvam', vars.VOICE_TTS_PROVIDER ?? 'sarvam'])
				const missingSpeech = [...selectedSpeech].filter((provider) => (provider === 'sarvam' || provider === 'gnani') && !speech[provider])
				reply(200, { servers: Object.keys(servers), canSaveKeys: !!saveKey, canAddServers: !!addServer, hasCodex: !!codex && !req.url.includes('?') && await codex.installed(),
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
		if (codex && req.method === 'POST' && req.url === '/api/local-connections/codex/sign-in' && req.headers.origin === origin) {
			try { await codex.signIn(); reply(200, { opened: true }) }
			catch { reply(422, { error: 'Could not open sign-in. Run codex login in Terminal and refresh the connection.' }) }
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
			const servers = await getServers()
			const server = typeof body.server === 'string' && Object.hasOwn(servers, body.server) && servers[body.server]
			if (!server) throw new Error('Choose a configured MCP server.')
			if (body.action === 'list') {
				const result = await runLocalMcp(server, 'tools/list', {}, controller.signal)
				reply(200, { tools: Array.isArray(result?.tools) ? result.tools : [], hasMore: !!result?.nextCursor })
			} else if (body.action === 'call' && typeof body.tool === 'string' && isObject(body.args)) {
				const result = await runLocalMcp(server, 'tools/call', { name: body.tool, arguments: body.args }, controller.signal)
				reply(200, { result })
			} else throw new Error('Choose a tool and enter a JSON object for its arguments.')
		} catch (error) {
			if (!controller.signal.aborted) reply(422, { error: error instanceof Error ? error.message : 'MCP request failed.' })
		} finally { running = false }
	}
}

async function readServers() {
	const raw = await readOptional(SETTINGS)
	const config = raw ? JSON.parse(raw) : { mcpServers: {} }
	if (!isObject(config.mcpServers)) throw new Error('Set mcpServers to an object in .socratica-mcp.json.')
	return config.mcpServers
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
	const value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
	if (!isObject(value)) throw new Error('Expected a JSON object.')
	return value
}
