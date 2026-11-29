import { spawn } from 'node:child_process'
import { StringDecoder } from 'node:string_decoder'
import { isAbsolute } from 'node:path'

const MAX_OUTPUT = 256 * 1024

/** Minimal stdio client for user-configured, already installed MCP servers. */
export async function runLocalMcp(server, method, params, signal) {
	if (typeof server.command !== 'string' || !isAbsolute(server.command)
		|| !Array.isArray(server.args) || !server.args.every(arg => typeof arg === 'string')) {
		throw new Error('Set an absolute command path and an args array in the MCP server configuration.')
	}
	signal?.throwIfAborted()
	// Pass the basic process environment and the server's own explicit configuration.
	const env = Object.fromEntries(['PATH', 'HOME', 'USERPROFILE', 'SYSTEMROOT', 'TMPDIR', 'TMP', 'TEMP', 'LANG']
		.filter(name => process.env[name] !== undefined).map(name => [name, process.env[name]]))
	let child
	try {
		child = spawn(server.command, server.args, {
			shell: false, windowsHide: true, cwd: server.cwd, env: { ...env, ...server.env }, stdio: ['pipe', 'pipe', 'ignore'],
		})
	} catch { throw new Error('Could not start the MCP server. Check its command and arguments.') }
	const pending = new Map()
	const decoder = new StringDecoder('utf8')
	let nextId = 0
	let buffer = ''
	let outputBytes = 0
	let failure
	const fail = (error) => {
		failure ??= error
		for (const { reject } of pending.values()) reject(failure)
		pending.clear()
	}
	const cancel = () => fail(new Error('The MCP request was cancelled.'))
	const timeout = setTimeout(() => fail(new Error('The MCP server did not respond within 15 seconds.')), 15000)
	signal?.addEventListener('abort', cancel, { once: true })
	child.on('error', () => fail(new Error('Could not start the MCP server. Check its command and arguments.')))
	child.stdin.on('error', () => fail(new Error('Could not write to the MCP server.')))
	child.on('close', () => fail(new Error('The MCP server exited before replying.')))
	child.stdout.on('data', (chunk) => {
		if (failure) return
		outputBytes += chunk.length
		if (outputBytes > MAX_OUTPUT) {
			fail(new Error('The MCP server returned too much data.'))
			return
		}
		buffer += decoder.write(chunk)
		for (let newline = buffer.indexOf('\n'); newline >= 0; newline = buffer.indexOf('\n')) {
			const line = buffer.slice(0, newline).trim()
			buffer = buffer.slice(newline + 1)
			if (!line) continue
			try {
				const message = JSON.parse(line)
				const request = pending.get(message.id)
				if (!request || message.jsonrpc !== '2.0' || Object.hasOwn(message, 'method')) continue
				pending.delete(message.id)
				if (message.error) request.reject(new Error('The MCP server rejected the request.'))
				else request.resolve(message.result)
			} catch {
				fail(new Error('The MCP server sent an invalid stdio message.'))
				break
			}
		}
	})
	const send = (message) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n')
	const request = (rpcMethod, input) => new Promise((resolve, reject) => {
		if (failure) { reject(failure); return }
		const id = ++nextId
		pending.set(id, { resolve, reject })
		send({ id, method: rpcMethod, params: input })
	})
	try {
		const version = '2025-06-18'
		const ready = await request('initialize', {
			protocolVersion: version, capabilities: {}, clientInfo: { name: 'Socratica', version: '0.1.0' },
		})
		if (![version, '2025-03-26', '2024-11-05'].includes(ready?.protocolVersion) || !ready?.capabilities?.tools) {
			throw new Error('This MCP server does not offer tools over a supported stdio protocol.')
		}
		send({ method: 'notifications/initialized' })
		return await request(method, params)
	} finally {
		clearTimeout(timeout)
		signal?.removeEventListener('abort', cancel)
		child.stdin.end()
		child.kill('SIGKILL')
	}
}
