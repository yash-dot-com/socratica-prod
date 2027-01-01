/** Provider diagnostics stay attached to the error instead of becoming a generic quota guess. */
export class SpeechServiceError extends Error {
	constructor(message: string, public readonly code = 'SPEECH_CONNECTION',
		public readonly retryable = true, public readonly requestId?: string,
		public readonly status?: number) { super(message); this.name = 'SpeechServiceError' }
}

export function speechError(error: unknown): SpeechServiceError {
	if (error instanceof SpeechServiceError) return error
	return new SpeechServiceError(error instanceof Error ? error.message : 'Speech connection failed.')
}

export function providerSpeechError(frame: any): SpeechServiceError {
	const data = frame?.data ?? frame?.error ?? frame
	const message = typeof data?.message === 'string' ? data.message.slice(0, 600)
		: typeof frame?.message === 'string' ? frame.message.slice(0, 600) : 'The speech provider rejected this request.'
	const code = String(data?.code ?? frame?.code ?? 'PROVIDER_ERROR').slice(0, 100)
	const rawStatus = Number(data?.status_code ?? data?.status ?? frame?.status)
	const status = Number.isFinite(rawStatus) && rawStatus >= 100 ? rawStatus : undefined
	const id = data?.request_id ?? data?.requestId ?? frame?.request_id
	// An explicit 408/429 is transient even when worded as a quota limit, unless the
	// account balance itself is exhausted, which retrying cannot fix.
	const exhausted = /insufficient_credits|credits? exhausted|account credits/i.test(`${code} ${message}`)
	const transient = (status === 408 || status === 429) && !exhausted
	const permanent = exhausted || (!transient && ((status !== undefined && status >= 400 && status < 500)
		|| /invalid|validation|unauthori[sz]ed|forbidden|api.key|quota|credits?|speaker|unsupported|character.limit/i.test(`${code} ${message}`)))
	return new SpeechServiceError(message, code, !permanent, typeof id === 'string' ? id.slice(0, 150) : undefined, status)
}
