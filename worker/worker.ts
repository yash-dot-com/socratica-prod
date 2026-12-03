import { ExecutionContext } from '@cloudflare/workers-types'
import { WorkerEntrypoint } from 'cloudflare:workers'
import { AutoRouter, cors, error, IRequest } from 'itty-router'
import { Environment } from './environment'
import { stream } from './routes/stream'
import { voice } from './routes/voice'

const { preflight, corsify } = cors({ origin: '*' })

const router = AutoRouter<IRequest, [env: Environment, ctx: ExecutionContext]>({
	before: [preflight],
	finally: [corsify],
	catch: (e) => {
		console.error(e)
		return error(e)
	},
}).post('/stream', stream)

export default class extends WorkerEntrypoint<Environment> {
	override async fetch(request: Request): Promise<Response> {
		// Only the packaged desktop proxy may reach its private local worker.
		const token = this.env.DESKTOP_WORKER_TOKEN
		if (this.env.DESKTOP_TUTOR && (!token || request.headers.get('x-socratica-worker-token') !== token)) {
			return new Response('Forbidden', { status: 403 })
		}
		const path = new URL(request.url).pathname
		if (request.method === 'GET' && (path === '/workspace' || path === '/workspace/')) {
			const workspace = new URL(request.url)
			workspace.pathname = '/'
			workspace.searchParams.set('workspace', '')
			return Response.redirect(workspace.href, 302)
		}
		// Return upgrade responses directly; CORS wrappers must not strip the WebSocket.
		if (path === '/api/voice' || path === '/api/voice/config') return voice(request, this.env)
		return router.fetch(request, this.env, this.ctx)
	}
}

// Make the durable object available to the cloudflare worker
export { AgentDurableObject } from './do/AgentDurableObject'
