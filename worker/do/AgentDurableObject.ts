import { DurableObject } from 'cloudflare:workers'
import { AutoRouter, error } from 'itty-router'
import { AgentPrompt } from '../../shared/types/AgentPrompt'
import { Environment } from '../environment'
import { AgentService } from './AgentService'

export class AgentDurableObject extends DurableObject<Environment> {
	service: AgentService

	constructor(ctx: DurableObjectState, env: Environment) {
		super(ctx, env)
		this.service = new AgentService(this.env) // swap this with your own service
	}

	private readonly router = AutoRouter({
		catch: (e) => {
			console.error(e)
			return error(e)
		},
	}).post('/stream', (request) => this.stream(request))

	// `fetch` is the entry point for all requests to the Durable Object
	override fetch(request: Request): Response | Promise<Response> {
		return this.router.fetch(request)
	}

	/**
	 * Stream changes from the model.
	 *
	 * @param request - The request object containing the prompt.
	 * @returns A Promise that resolves to a Response object containing the streamed changes.
	 */
	private async stream(request: Request): Promise<Response> {
		const encoder = new TextEncoder()
		const { readable, writable } = new TransformStream()
		const writer = writable.getWriter()
		const controller = new AbortController()
		const abort = () => controller.abort()
		request.signal.addEventListener('abort', abort, { once: true })
		if (request.signal.aborted) abort()
		// A disconnected SSE consumer also cancels the upstream model generation.
		void writer.closed.catch(abort)

		const send = (data: unknown) => writer.write(encoder.encode(`data: ${JSON.stringify(data)}\n\n`))

		;(async () => {
			try {
				const prompt = (await request.json()) as AgentPrompt
				const query = prompt.messages?.webSearch === true && prompt.messages.requestSource === 'user'
					&& typeof prompt.messages.agentMessages?.[0] === 'string' ? prompt.messages.agentMessages[0].trim() : ''
				const lessons = request.headers.get('X-Socratica-Lesson')
				for await (const change of this.service.stream(prompt, controller.signal,
					query ? (result) => send({ type: 'web-search', result }) : undefined,
					lessons ? { previewShapes: lessons === 'delta', send } : undefined)) {
					await send(change)
				}
				await writer.close()
			} catch (error: any) {
				if (controller.signal.aborted) {
					try { await writer.abort(error) } catch { /* Consumer already disconnected. */ }
					return
				}
				console.error('Stream error:', error)

				// Send error through the stream
				const errorData = `data: ${JSON.stringify({ error: error.message })}\n\n`
				try {
					await writer.write(encoder.encode(errorData))
					await writer.close()
				} catch (writeError) {
					await writer.abort(writeError)
				}
			} finally {
				request.signal.removeEventListener('abort', abort)
			}
		})()

		return new Response(readable, {
			headers: {
				'Content-Type': 'text/event-stream',
				'Cache-Control': 'no-cache, no-transform',
				Connection: 'keep-alive',
				'X-Accel-Buffering': 'no',
				'Transfer-Encoding': 'chunked',
				'Access-Control-Allow-Origin': '*',
				'Access-Control-Allow-Methods': 'POST, OPTIONS',
				'Access-Control-Allow-Headers': 'Content-Type',
			},
		})
	}
}
