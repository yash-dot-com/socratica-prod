import { readRequest } from './vite-local-connections.mjs'

// The child process is per turn. Every meaningful CLI event renews its idle
// window without extending a cancelled request or starting a second turn.
export function tutorActivity(signal) {
	const idle = new AbortController()
	let timer
	return {
		signal: AbortSignal.any([signal, idle.signal]),
		progress() {
			clearTimeout(timer)
			timer = setTimeout(() => idle.abort(), 300_000)
		},
		dispose() { clearTimeout(timer) },
	}
}

export function createDesktopTutorHandler(token, tutors, cliConnections) {
	return async (req, res, next) => {
		if (req.url !== '/private/desktop-tutor') { next(); return }
		if (req.method !== 'POST' || req.headers.authorization !== `Bearer ${token}`) {
			res.writeHead(403).end('Forbidden')
			return
		}
		const controller = new AbortController()
		res.on('close', () => controller.abort())
		const emit = value => { if (!controller.signal.aborted) res.write(JSON.stringify(value) + '\n') }
		res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' })
		try {
			const body = await readRequest(req, 12 * 1024 * 1024)
			const provider = body.provider === 'claude-code' ? 'claude' : ['codex', 'antigravity'].includes(body.provider) ? body.provider : undefined
			if (!provider || !tutors[provider] || typeof body.system !== 'string' || !Array.isArray(body.input)) {
				throw new Error('Choose a supported local tutor.')
			}
			const settings = await cliConnections?.read()
			if (settings?.[provider] === false || (provider === 'antigravity' && !settings?.antigravity)) {
				throw new Error('This CLI is disconnected. Reconnect it in Local connections.')
			}
			if (provider === 'codex') body.codexModel = settings?.codexModel
			await tutors[provider].tutor(body, controller.signal, text => emit({ text }), source => emit({ source }))
		} catch (error) { emit({ error: error instanceof Error ? error.message : 'The local tutor is unavailable.' }) }
		res.end()
	}
}
