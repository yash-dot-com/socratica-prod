import { readRequest } from './vite-local-connections.mjs'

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
			const provider = body.provider === 'claude-code' ? 'claude' : body.provider === 'codex' ? 'codex' : undefined
			if (!provider || typeof body.system !== 'string' || !Array.isArray(body.input)) {
				throw new Error('Choose a supported local tutor.')
			}
			if (cliConnections && (await cliConnections.read())[provider] === false) {
				throw new Error('This CLI is disconnected. Reconnect it in Local connections.')
			}
			await tutors[provider].tutor(body, controller.signal, text => emit({ text }), source => emit({ source }))
		} catch (error) { emit({ error: error instanceof Error ? error.message : 'The local tutor is unavailable.' }) }
		res.end()
	}
}
