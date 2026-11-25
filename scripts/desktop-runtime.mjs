import { spawn } from 'node:child_process'
import { createReadStream } from 'node:fs'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const host = '127.0.0.1'
const files = fileURLToPath(new URL('./client/', import.meta.url))
const workerConfig = fileURLToPath(new URL('./worker.capnp', import.meta.url))
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
	'.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' }
const parentPort = Number(process.argv[3] ?? 17437)
const origin = `http://${host}:${parentPort}`
const binary = process.argv[2]

async function startWorker() {
	const directory = await mkdtemp(join(tmpdir(), 'socratic-'))
	const socketPath = join(directory, 'w.sock')
	const child = spawn(binary, ['serve', workerConfig, '--socket-addr', `worker=unix:${socketPath}`, '--control-fd', '3'],
		{ stdio: ['ignore', 'ignore', 'inherit', 'pipe'] })
	const closed = new Promise(resolve => child.once('close', () => { void rm(directory, { recursive: true, force: true }); resolve() }))
	try {
		await new Promise((resolve, reject) => {
			const timeout = setTimeout(() => reject(new Error('The Worker did not start.')), 10000)
			const ready = () => { clearTimeout(timeout); resolve() }
			const failed = () => { clearTimeout(timeout); reject(new Error('The Worker could not start.')) }
			child.stdio[3].once('data', ready)
			child.once('error', failed)
			child.once('exit', failed)
		})
		return { child, socketPath, closed }
	} catch (error) {
		child.kill()
		throw error
	}
}

const worker = await startWorker()
const sameOrigin = req => req.headers.origin === origin
const validHost = req => req.headers.host === `${host}:${parentPort}`
const canAccess = req => validHost(req) && req.headers['sec-fetch-site'] !== 'cross-site'

function proxy(req, onError) {
	const outgoing = request({ socketPath: worker.socketPath, path: req.url, method: req.method, headers: req.headers })
	outgoing.on('error', onError)
	return outgoing
}

const server = createServer(async (req, res) => {
	res.setHeader('X-Content-Type-Options', 'nosniff')
	res.setHeader('Content-Security-Policy', "frame-ancestors 'none'")
	function send(status, message) { res.writeHead(status).end(message) }
	if (!canAccess(req)) { send(403, 'Open this page from Socratica.'); return }
	const path = req.url.split('?')[0]
	if (path === '/stream' || path === '/api/voice/config') {
		if (path === '/stream' ? req.method !== 'POST' || !sameOrigin(req) : req.method !== 'GET') {
			send(403, 'Open this connection from Socratica.'); return
		}
		const outgoing = proxy(req, () => res.headersSent ? res.destroy() : send(502, 'The local Worker is unavailable.'))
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
	const outgoing = proxy(req, () => socket.destroy())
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
	worker.child.kill()
	await worker.closed
	process.exit(code)
}
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => void stop(0))
process.stdin.once('end', () => void stop(0))
process.stdin.resume()
worker.child.once('exit', () => void stop(1))
server.once('error', () => { console.error('Socratica could not bind its loopback port.'); void stop(1) })
server.listen(parentPort, host, () => console.log('ready'))
