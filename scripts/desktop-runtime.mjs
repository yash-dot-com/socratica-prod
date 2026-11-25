import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { createServer, request } from 'node:http'
import { homedir, tmpdir } from 'node:os'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createDesktopCodex } from './desktop-codex.mjs'
import { desktopSearchPath, discoverMcpServers, normalizeMcpServer } from './desktop-discovery.mjs'
import { editKey, isObject, readObject, workerEnvironment, writePrivateObject } from './desktop-settings.mjs'
import { createLocalConnections, readRequest } from './vite-local-connections.mjs'

const host = '127.0.0.1'
const files = fileURLToPath(new URL('./client/', import.meta.url))
const workerConfig = fileURLToPath(new URL('./worker.capnp', import.meta.url))
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
	'.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' }
const parentPort = Number(process.argv[3] ?? 17437)
const origin = `http://${host}:${parentPort}`
const binary = process.argv[2]
const data = process.env.SOCRATICA_APP_DATA ?? join(homedir(), 'Library', 'Application Support', 'app.socratica.notebook')
const settingsFile = 'providers.json'
const mcpFile = 'mcp.json'
const tutorToken = randomBytes(32).toString('hex')
const codex = createDesktopCodex(data)
const workers = new Set()

async function startWorker(settings) {
	const directory = await mkdtemp(join(tmpdir(), 'socratic-'))
	const socketPath = join(directory, 'w.sock')
	const child = spawn(binary, ['serve', workerConfig, '--socket-addr', `worker=unix:${socketPath}`, '--control-fd', '3',
		'--external-addr', `native-tutor=${host}:${parentPort}`], {
		env: { PATH: process.env.PATH ?? '/usr/bin:/bin', ...workerEnvironment(settings), DESKTOP_TUTOR_TOKEN: tutorToken },
		stdio: ['ignore', 'ignore', 'inherit', 'pipe'],
	})
	const instance = { child, socketPath, active: 0, retired: false }
	instance.closed = new Promise(resolve => child.once('close', () => {
		workers.delete(instance)
		void rm(directory, { recursive: true, force: true })
		resolve()
	}))
	workers.add(instance)
	try {
		await new Promise((resolve, reject) => {
			const timeout = setTimeout(() => reject(new Error('The Worker did not start.')), 10000)
			const ready = () => { clearTimeout(timeout); resolve() }
			const failed = () => { clearTimeout(timeout); reject(new Error('The Worker could not start.')) }
			child.stdio[3].once('data', ready)
			child.once('error', failed)
			child.once('exit', failed)
		})
		return instance
	} catch (error) {
		child.kill()
		throw error
	}
}

let settings = await readObject(join(data, settingsFile))
let worker
let keyUpdates = Promise.resolve()
let serverUpdates = Promise.resolve()
async function switchWorker(next) {
	const candidate = await startWorker(next)
	try { await writePrivateObject(data, settingsFile, next) }
	catch (error) { candidate.child.kill(); throw error }
	const previous = worker
	setWorker(candidate)
	settings = next
	previous.retired = true
	if (!previous.active) previous.child.kill()
}
function setWorker(instance) {
	worker = instance
	worker.child.once('exit', () => { if (worker === instance) void stop(1) })
}
setWorker(await startWorker(settings))
const connections = createLocalConnections({
	origin,
	codex,
	getKeys: () => workerEnvironment(settings),
	getServers: () => discoverMcpServers(data),
	addServer(input) {
		const update = serverUpdates.then(async () => {
			const name = typeof input.name === 'string' ? input.name.trim() : ''
			if (!name || name.length > 80) throw new Error('Enter a short name for this MCP server.')
			const config = await readObject(join(data, mcpFile))
			const servers = isObject(config.mcpServers) ? config.mcpServers : {}
			if (Object.hasOwn(servers, name)) throw new Error('An MCP server already has that name.')
			const server = await normalizeMcpServer(input, await desktopSearchPath())
			if (!server) throw new Error('Enter the command for an already installed MCP server.')
			await writePrivateObject(data, mcpFile, { ...config, mcpServers: { ...servers, [name]: { command: server.command, args: server.args } } })
			return name
		})
		serverUpdates = update.catch(() => {})
		return update
	},
	saveKey(provider, key) {
		const update = keyUpdates.then(() => switchWorker(editKey(settings, provider, key)))
		keyUpdates = update.catch(() => {})
		return update
	},
})
const sameOrigin = req => req.headers.origin === origin
const validHost = req => req.headers.host === `${host}:${parentPort}`
const canAccess = req => validHost(req) && req.headers['sec-fetch-site'] !== 'cross-site'

function proxy(req, client, onError) {
	const instance = worker
	instance.active++
	client.once('close', () => {
		instance.active--
		if (instance.retired && !instance.active) instance.child.kill()
	})
	const outgoing = request({ socketPath: instance.socketPath, path: req.url, method: req.method, headers: req.headers })
	outgoing.on('error', onError)
	return outgoing
}

const server = createServer(async (req, res) => {
	res.setHeader('X-Content-Type-Options', 'nosniff')
	res.setHeader('Content-Security-Policy', "frame-ancestors 'none'")
	function send(status, message) { res.writeHead(status).end(message) }
	if (req.url === '/private/desktop-tutor') {
		if (req.method !== 'POST' || req.headers.authorization !== `Bearer ${tutorToken}`) { send(403, 'Forbidden'); return }
		const controller = new AbortController()
		res.on('close', () => controller.abort())
		const emit = value => { if (!controller.signal.aborted) res.write(JSON.stringify(value) + '\n') }
		res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' })
		try {
			const body = await readRequest(req, 12 * 1024 * 1024)
			await codex.tutor(body, controller.signal, text => emit({ text }))
		} catch (error) { emit({ error: error instanceof Error ? error.message : 'The local Codex tutor is unavailable.' }) }
		res.end()
		return
	}
	if (!canAccess(req)) { send(403, 'Open this page from Socratica.'); return }
	const path = req.url.split('?')[0]
	if (path.startsWith('/api/local-connections/')) { await connections(req, res, () => send(404, 'Connection not found.')); return }
	if (path === '/stream' || path === '/api/voice/config') {
		if (path === '/stream' ? req.method !== 'POST' || !sameOrigin(req) : req.method !== 'GET') {
			send(403, 'Open this connection from Socratica.'); return
		}
		const outgoing = proxy(req, res, () => res.headersSent ? res.destroy() : send(502, 'The local Worker is unavailable.'))
		res.on('close', () => { if (!res.writableFinished) outgoing.destroy() })
		outgoing.on('response', incoming => {
			res.writeHead(incoming.statusCode, incoming.headers)
			incoming.on('error', () => res.destroy())
			incoming.pipe(res)
		})
		req.pipe(outgoing)
		return
	}
	if (req.method !== 'GET' && req.method !== 'HEAD') { send(405, 'Method not allowed.'); return }
	try {
		const asset = path === '/' ? '/index.html' : decodeURIComponent(path)
		if (asset.split('/').some(part => part.startsWith('.'))) { send(404, 'File not found.'); return }
		const file = resolve(files, '.' + asset)
		const info = file.startsWith(resolve(files) + sep) && await stat(file)
		if (!info?.isFile()) { send(404, 'File not found.'); return }
		res.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream')
		res.setHeader('Content-Length', info.size)
		if (asset.startsWith('/assets/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
		if (req.method === 'HEAD') { res.end(); return }
		const source = createReadStream(file)
		source.on('error', () => res.destroy())
		res.on('close', () => source.destroy())
		source.pipe(res)
	} catch { send(404, 'File not found.') }
})

server.on('upgrade', (req, socket, head) => {
	if (!canAccess(req) || !sameOrigin(req) || req.url.split('?')[0] !== '/api/voice') {
		socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return
	}
	const outgoing = proxy(req, socket, () => socket.destroy())
	const writeHead = incoming => {
		const headers = []
		for (let index = 0; index < incoming.rawHeaders.length; index += 2) {
			headers.push(`${incoming.rawHeaders[index]}: ${incoming.rawHeaders[index + 1]}\r\n`)
		}
		socket.write(`HTTP/1.1 ${incoming.statusCode} ${incoming.statusMessage}\r\n${headers.join('')}\r\n`)
	}
	socket.on('error', () => outgoing.destroy())
	socket.on('close', () => outgoing.destroy())
	outgoing.on('response', incoming => { writeHead(incoming); incoming.pipe(socket) })
	outgoing.on('upgrade', (incoming, backend, backendHead) => {
		writeHead(incoming)
		if (head.length) backend.write(head)
		if (backendHead.length) socket.write(backendHead)
		socket.on('close', () => backend.destroy())
		backend.on('error', () => socket.destroy())
		backend.on('close', () => socket.destroy())
		socket.pipe(backend).pipe(socket)
	})
	outgoing.end()
})

let closing = false
async function stop(code) {
	if (closing) return
	closing = true
	server.close()
	server.closeAllConnections()
	const stopping = [...workers]
	for (const instance of stopping) instance.child.kill()
	await Promise.all([codex.close(), ...stopping.map(instance => instance.closed)])
	process.exit(code)
}
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => void stop(0))
process.stdin.once('end', () => void stop(0))
process.stdin.resume()
server.once('error', () => { console.error('Socratica could not bind its loopback port.'); void stop(1) })
server.listen(parentPort, host, () => console.log('ready'))
