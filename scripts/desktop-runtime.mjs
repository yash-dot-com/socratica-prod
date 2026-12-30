import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer, request } from 'node:http'
import { homedir } from 'node:os'
import { extname, join, resolve, sep } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { createDesktopAntigravity } from './desktop-antigravity.mjs'
import { createDesktopClaude } from './desktop-claude.mjs'
import { createDesktopCodex } from './desktop-codex.mjs'
import { createMcpServerStore, discoverMcpServers } from './desktop-discovery.mjs'
import { createCliConnectionStore, editKey, readObject, workerEnvironment, writePrivateObject } from './desktop-settings.mjs'
import { createDesktopTutorHandler } from './desktop-tutor.mjs'
import { createLocalConnections } from './vite-local-connections.mjs'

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
const tutorToken = randomBytes(32).toString('hex')
const workerToken = randomBytes(32).toString('hex')
const codex = createDesktopCodex(data)
const antigravity = createDesktopAntigravity()
const workers = new Set()

async function startWorker(settings) {
	const child = spawn(binary, ['serve', workerConfig, '--socket-addr', `worker=${host}:0`, '--control-fd', '3',
		'--external-addr', `native-tutor=${host}:${parentPort}`], {
		env: { PATH: process.env.PATH ?? '/usr/bin:/bin', SystemRoot: process.env.SystemRoot,
			...workerEnvironment(settings), DESKTOP_TUTOR_TOKEN: tutorToken, DESKTOP_WORKER_TOKEN: workerToken },
		stdio: ['ignore', 'ignore', 'inherit', 'pipe'],
		windowsHide: true,
	})
	const instance = { child, port: 0, active: 0, retired: false }
	instance.closed = new Promise(resolve => child.once('close', () => {
		workers.delete(instance)
		resolve()
	}))
	workers.add(instance)
	try {
		const control = createInterface({ input: child.stdio[3] })
		let timeout
		try {
			instance.port = await new Promise((resolve, reject) => {
				timeout = setTimeout(() => reject(new Error('The Worker did not start.')), 10000)
				child.once('error', reject)
				child.once('exit', () => reject(new Error('The Worker could not start.')))
				control.on('line', line => {
					let event
					try { event = JSON.parse(line) } catch { return }
					if (event.event === 'listen' && event.socket === 'worker' &&
						Number.isInteger(event.port) && event.port > 0) resolve(event.port)
				})
			})
		} finally {
			clearTimeout(timeout)
			control.close()
		}
		return instance
	} catch (error) {
		child.kill()
		throw error
	}
}

let settings = await readObject(join(data, settingsFile))
const claude = createDesktopClaude(() => workerEnvironment(settings).ANTHROPIC_API_KEY)
const cliConnections = createCliConnectionStore(data)
const tutor = createDesktopTutorHandler(tutorToken, { codex, claude, antigravity }, cliConnections)
let worker
let keyUpdates = Promise.resolve()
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
	cliConnections,
	codex,
	claude,
	antigravity,
	getKeys: () => workerEnvironment(settings),
	getServers: name => discoverMcpServers(data, { name }),
	addServer: createMcpServerStore(data),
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
	const outgoing = request({ host, port: instance.port, path: req.url, method: req.method,
		headers: { ...req.headers, 'x-socratica-worker-token': workerToken } })
	outgoing.on('error', onError)
	return outgoing
}

const server = createServer(async (req, res) => {
	res.setHeader('X-Content-Type-Options', 'nosniff')
	res.setHeader('Content-Security-Policy', "frame-ancestors 'none'")
	function send(status, message) { res.writeHead(status).end(message) }
	if (req.url === '/private/desktop-tutor') {
		await tutor(req, res, () => send(404, 'Not found.'))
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
server.once('error', () => { console.error(`Socratica could not open port ${parentPort}. Close the other server or choose a different port.`); void stop(1) })
server.listen(parentPort, host, () => console.log('ready'))
