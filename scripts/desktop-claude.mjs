import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { tutorActivity } from './desktop-tutor.mjs'
import { createInterface } from 'node:readline'
import { desktopCliEnvironment, desktopSearchPath, findExecutable } from './desktop-discovery.mjs'

export function createDesktopClaude(getKey) {
	return {
		async installed() { return Boolean(await findExecutable('claude', await desktopSearchPath())) },
		async tutor(body, signal, emit, source) {
			const key = await getKey()
			if (!key) throw new Error('Claude Code needs an Anthropic API key. Add one in Local connections.')
			const paths = await desktopSearchPath()
			const binary = await findExecutable('claude', paths)
			if (!binary) throw new Error('Install Claude Code on this computer, then check the installation in Local connections.')
			const cwd = await mkdtemp(join(tmpdir(), 'socratica-claude-'))
			try {
				await streamClaude(binary, { cwd, env: { ...desktopCliEnvironment(paths), ANTHROPIC_API_KEY: key } }, body, signal, emit, source)
			} finally { await rm(cwd, { recursive: true, force: true }) }
		},
	}
}

export async function streamClaude(binary, options, { system, input, webSearch }, signal, emit, source) {
	const activity = tutorActivity(signal)
	const run = activity.signal
	run.throwIfAborted()
	const content = input.flatMap(item => {
		if (item.type === 'text') return [{ type: 'text', text: item.text }]
		const image = item.type === 'image' && /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/=]+)$/.exec(item.url)
		return image ? [{ type: 'image', source: { type: 'base64', media_type: image[1], data: image[2] } }] : []
	})
	const child = spawn(binary, ['--print', '--bare', '--input-format', 'stream-json', '--output-format', 'stream-json',
		'--verbose', '--include-partial-messages', '--no-session-persistence', '--tools', webSearch === true ? 'WebSearch' : '',
		...(webSearch === true ? ['--allowedTools', 'WebSearch'] : []),
		'--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--disallowedTools', 'mcp__*', 'EndConversation',
		'--system-prompt', `${system}\n\nReturn only the JSON for Socratica's canvas and tutor. ${webSearch === true ? 'Use only WebSearch.' : 'Do not use tools or run commands.'}`],
		{ ...options, signal: run, killSignal: 'SIGKILL', stdio: ['pipe', 'pipe', 'ignore'] })
	activity.progress()
	const closed = new Promise(resolve => {
		child.on('error', () => {})
		child.once('close', resolve)
	})
	child.stdin.on('error', () => {})
	child.stdin.end(JSON.stringify({ type: 'user', session_id: '', parent_tool_use_id: null, message: { role: 'user', content } }) + '\n')
	let streamed = false
	let result
	try {
		for await (const line of createInterface({ input: child.stdout, crlfDelay: Infinity })) {
			if (run.aborted) break
			let event
			try { event = JSON.parse(line) } catch { continue }
			if (event.type === 'stream_event' || event.type === 'assistant' || event.type === 'user') activity.progress()
			const delta = event.type === 'stream_event' && event.event?.type === 'content_block_delta' && event.event.delta
			// A search turn can contain prose before tool use. Only its final answer is canvas JSON.
			if (webSearch !== true && delta?.type === 'text_delta' && typeof delta.text === 'string' && delta.text) {
				streamed = true
				emit(delta.text)
			}
			if (webSearch === true && event.type === 'user' && Array.isArray(event.tool_use_result?.content)) {
				for (const group of event.tool_use_result.content) {
					if (!Array.isArray(group?.content)) continue
					for (const item of group.content) {
						if (typeof item?.url === 'string') source?.({ url: item.url, title: item.title })
					}
				}
			}
			if (event.type === 'result') result = event
		}
		const code = await closed
		signal.throwIfAborted()
		if (run.aborted) throw new Error('Claude Code timed out after five minutes without progress. Try again.')
		if (code !== 0 || result?.subtype !== 'success' || result.is_error || (!streamed && !result.result)) {
			throw new Error('Claude Code did not complete the reply. Check your Anthropic API key, usage limits, and CLI version.')
		}
		if (!streamed && typeof result.result === 'string') emit(result.result)
	} finally {
		activity.dispose()
		if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
		await closed
	}
}
