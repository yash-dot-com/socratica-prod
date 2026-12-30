#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { openBrowser } from './desktop-discovery.mjs'

const usage = `Usage: socratica [--port 17438] [--no-open] [--json]

Start the local Socratica workspace. Press Ctrl+C to stop.
  --port N     Use this exact local port (otherwise try 17438–17448)
  --no-open    Print the URL without opening a browser
  --json       Print one JSON ready event and leave the browser closed
  -h, --help   Show this help`
const defaultPort = 17438
let port
let open = true
let json = false
const args = process.argv.slice(2)
while (args.length) {
	const option = args.shift()
	if (option === '--help' || option === '-h') { console.log(usage); process.exit(0) }
	if (option === '--json') { json = true; open = false; continue }
	if (option === '--no-open') { open = false; continue }
	if (option === '--port' && /^\d+$/.test(args[0])) {
		port = Number(args.shift())
		if (port > 0 && port <= 65535) continue
	}
	console.error(usage)
	process.exit(2)
}

const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 22 || (major === 22 && minor < 12)) {
	console.error('Socratica needs Node.js 22.12 or newer. Update Node.js and try again.')
	process.exit(1)
}

// An explicit port identifies a browser storage origin. Never change it silently.
function available(port) {
	return new Promise((resolve, reject) => {
		const server = createServer(socket => socket.destroy())
		server.once('error', error => error.code === 'EADDRINUSE' ? resolve(false) : reject(error))
		server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)))
	})
}
if (port === undefined) {
	port = defaultPort
	while (port <= defaultPort + 10 && !(await available(port))) port++
	if (port > defaultPort + 10) {
		console.error('No free Socratica port. Choose a port with --port N.')
		process.exit(1)
	}
	if (port !== defaultPort) {
		console.error(`Port ${defaultPort} is busy. Using ${port} with separate browser storage. Add --port ${port} next time to reopen these chats.`)
	}
}

const data = process.env.SOCRATICA_APP_DATA || join(homedir(), '.socratica', 'browser')
await mkdir(data, { recursive: true, mode: 0o700 })
const runtime = fileURLToPath(new URL('./desktop-runtime.mjs', import.meta.url))
const binary = createRequire(import.meta.url)('workerd').default
const url = `http://127.0.0.1:${port}/`
const child = spawn(process.execPath, [runtime, binary, String(port)], {
	env: { ...process.env, SOCRATICA_APP_DATA: data },
	stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true,
})
let stopping = false
function stop() {
	stopping = true
	child.stdin.end()
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop)
child.stdin.on('error', () => {})
child.on('error', error => console.error(error.message))
child.once('close', code => { process.exitCode = stopping ? 0 : code ?? 1 })
createInterface({ input: child.stdout }).once('line', async line => {
	if (line !== 'ready' || stopping) return
	if (json) {
		console.log(JSON.stringify({ status: 'ready', url }))
		return
	}
	console.log(`Socratica is running at ${url}\nKeep this terminal open. Press Ctrl+C to stop.`)
	if (open) {
		try { await openBrowser(url) }
		catch { console.warn(`Open ${url} in your browser.`) }
	}
})
