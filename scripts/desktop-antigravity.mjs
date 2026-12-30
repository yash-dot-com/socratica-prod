import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { tutorActivity } from './desktop-tutor.mjs'
import { createInterface } from 'node:readline'
import { desktopCliEnvironment, desktopSearchPath, findExecutable } from './desktop-discovery.mjs'

export function createDesktopAntigravity() {
	return {
		async installed() { return Boolean(await findExecutable('agy', await desktopSearchPath())) },
		async tutor(body, signal, emit) {
			if (body.webSearch) throw new Error('Turn off web search to use Antigravity CLI.')
			const paths = await desktopSearchPath()
			const binary = await findExecutable('agy', paths)
			if (!binary) throw new Error('Install Antigravity CLI and sign in with agy first.')
			const cwd = await mkdtemp(join(tmpdir(), 'socratica-agy-'))
			try {
				await streamAntigravity(binary, { cwd, env: desktopCliEnvironment(paths) }, body, signal, emit)
			} finally { await rm(cwd, { recursive: true, force: true }) }
		},
	}
}

// ACP supports board images. Each turn gets a fresh workspace and only Socratica's supplied history.
export async function streamAntigravity(binary, options, { system, input }, signal, emit) {
	const activity = tutorActivity(signal)
	const run = activity.signal
	run.throwIfAborted()
	const prompt = [{ type: 'text', text: system + '\nReturn only Socratica canvas JSON. Do not use tools, files or commands.' }]
	for (const item of input) {
		if (item.type === 'text') { prompt.push({ type: 'text', text: item.text }); continue }
		const image = item.type === 'image' && /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/=]+)$/.exec(item.url)
		if (!image) throw new Error('Antigravity needs text or a supported board image.')
		prompt.push({ type: 'image', mimeType: image[1], data: image[2] })
	}
	const child = spawn(binary, ['acp', '--stdio', '--sandbox', '--include-default-customizations=false', '--disable-telemetry'],
		{ ...options, signal: run, killSignal: 'SIGKILL', windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] })
	activity.progress()
	const closed = new Promise(resolve => child.once('close', resolve))
	child.on('error', () => {})
	child.stdin.on('error', () => {})
	const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })[Symbol.asyncIterator]()
	const send = message => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n')
	let sessionId
	let received = false
	let next = 0
	async function call(method, params) {
		const id = ++next
		send({ id, method, params })
		for (;;) {
			const line = await lines.next()
			signal.throwIfAborted()
			if (run.aborted) throw new Error('Antigravity timed out after five minutes without progress. Try again.')
			if (line.done) throw new Error('Antigravity stopped. Check your installation and sign in with agy.')
			let message
			try { message = JSON.parse(line.value) } catch { continue }
			if (message.method && message.id !== undefined) {
				send(message.method === 'session/request_permission'
					? { id: message.id, result: { outcome: { outcome: 'cancelled' } } }
					: { id: message.id, error: { code: -32601, message: 'Client tools are unavailable.' } })
				continue
			}
			if (message.method === 'session/update' && method === 'session/prompt' && message.params?.sessionId === sessionId) {
				activity.progress()
				const update = message.params.update
				if (update?.sessionUpdate === 'agent_message_chunk' && update.content?.type === 'text' && update.content.text) {
					received = true
					emit(update.content.text)
				}
			}
			if (message.id !== id) continue
			activity.progress()
			if (message.error || !message.result) throw new Error('Antigravity could not complete the request. Check your agy login and usage limits.')
			return message.result
		}
	}
	try {
		const init = await call('initialize', { protocolVersion: 1, clientCapabilities: {} })
		if (init.protocolVersion !== 1 || (prompt.some(item => item.type === 'image') && !init.agentCapabilities?.promptCapabilities?.image)) {
			throw new Error('Update Antigravity CLI for image-capable ACP support.')
		}
		const session = await call('session/new', { cwd: options.cwd, mcpServers: [] })
		sessionId = session.sessionId
		if (!sessionId) throw new Error('Antigravity could not start a session.')
		if (session.modes?.currentModeId !== 'plan') await call('session/set_mode', { sessionId, modeId: 'plan' })
		const { stopReason } = await call('session/prompt', { sessionId, prompt })
		if (stopReason !== 'end_turn' || !received) throw new Error('Antigravity did not finish its reply.')
	} finally {
		activity.dispose()
		child.stdin.end()
		if (child.exitCode === null && child.signalCode === null) child.kill()
		await closed
	}
}
