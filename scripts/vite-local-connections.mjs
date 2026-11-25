import { readFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import { runLocalMcp } from './local-mcp.mjs'

const HOST = '127.0.0.1:17437'
const SETTINGS = new URL('../.socratica-mcp.json', import.meta.url)
const KEYS = new URL('../.dev.vars', import.meta.url)
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)

async function readOptional(path) {
	try { return await readFile(path, 'utf8') }
	catch (error) {
		if (error.code === 'ENOENT') return ''
		throw error
	}
}

export function localConnections() {
	let running = false
	const middleware = async (req, res, next) => {
		if (!req.url?.startsWith('/api/local-connections/')) { next(); return }
		const reply = (status, value) => {
			res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
			res.end(JSON.stringify(value))
		}
		if (req.socket.remoteAddress !== '127.0.0.1' || req.headers.host !== HOST || req.headers['x-socratica-local'] !== '1'
			|| (req.headers.origin && req.headers.origin !== 'http://' + HOST)) {
			reply(403, { error: 'Open connections from the local Socratica workspace.' })
			return
		}
		if (req.method === 'GET' && req.url === '/api/local-connections/status') {
			try {
				const servers = await readServers()
				const vars = parseEnv(await readOptional(KEYS))
				reply(200, { servers: Object.keys(servers),
					providers: { anthropic: !!vars.ANTHROPIC_API_KEY, google: !!vars.GOOGLE_API_KEY, openai: !!vars.OPENAI_API_KEY },
					speech: { sarvam: !!vars.SARVAM_API_KEY, gnani: !!vars.GNANI_API_KEY } })
			} catch { reply(422, { error: 'Check the format of .dev.vars and .socratica-mcp.json.' }) }
			return
		}
		if (req.method !== 'POST' || req.url !== '/api/local-connections/mcp' || req.headers.origin !== 'http://' + HOST) {
			reply(405, { error: 'This connection action is not available.' })
			return
		}
		if (running) { reply(409, { error: 'Wait for the current MCP request to finish.' }); return }
		running = true
		const controller = new AbortController()
		res.on('close', () => controller.abort())
		try {
			const body = await readRequest(req)
			const servers = await readServers()
			const server = typeof body.server === 'string' && Object.hasOwn(servers, body.server) && servers[body.server]
			if (!server) throw new Error('Choose a configured MCP server.')
			if (body.action === 'list') {
				const result = await runLocalMcp(server, 'tools/list', {}, controller.signal)
				reply(200, { tools: Array.isArray(result?.tools) ? result.tools : [], hasMore: !!result?.nextCursor })
			} else if (body.action === 'call' && typeof body.tool === 'string' && object(body.args)) {
				const result = await runLocalMcp(server, 'tools/call', { name: body.tool, arguments: body.args }, controller.signal)
				reply(200, { result })
			} else throw new Error('Choose a tool and enter a JSON object for its arguments.')
		} catch (error) {
			if (!controller.signal.aborted) reply(422, { error: error instanceof Error ? error.message : 'MCP request failed.' })
		} finally { running = false }
	}
	return {
		name: 'socratica-local-connections',
		configureServer(server) { server.middlewares.use(middleware) },
		configurePreviewServer(server) { server.middlewares.use(middleware) },
	}
}

async function readServers() {
	const raw = await readOptional(SETTINGS)
	const config = raw ? JSON.parse(raw) : { mcpServers: {} }
	if (!object(config.mcpServers)) throw new Error('Set mcpServers to an object in .socratica-mcp.json.')
	return config.mcpServers
}

async function readRequest(req) {
	if (req.headers['content-type'] !== 'application/json') throw new Error('Expected a JSON request.')
	const chunks = []
	let size = 0
	for await (const chunk of req) {
		size += chunk.length
		if (size > 32 * 1024) throw new Error('The MCP request is too large.')
		chunks.push(chunk)
	}
	const value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
	if (!object(value)) throw new Error('Expected a JSON object.')
	return value
}
