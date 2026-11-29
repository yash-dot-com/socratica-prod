import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

// Use the same isolated TypeScript transpilation approach as the persistence tests.
function load(path, dependencies = {}) {
	const source = readFileSync(new URL(path, import.meta.url), 'utf8')
	const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
	const exports = {}
	new Function('require', 'exports', js)((id) => {
		if (id in dependencies) return dependencies[id]
		throw new Error(`Unexpected dependency ${id}`)
	}, exports)
	return exports
}
const provider = load('../worker/voice/provider.ts')
const gnani = load('../worker/voice/gnani.ts')
const voiceTypes = load('../shared/types/Voice.ts')
const { VOICE_LANGUAGES } = voiceTypes
const { voice } = load('../worker/routes/voice.ts', {
	'../../shared/types/Voice': voiceTypes, '../voice/provider': provider, '../voice/gnani': gnani,
})
const key = 'private-test-key'
const env = { SARVAM_API_KEY: key, GNANI_API_KEY: key }
const base64 = (bytes) => Buffer.from(bytes).toString('base64')

function adapter(channel = 'stt', language = 'en-IN') {
	const upstream = [], client = [], errors = []
	let instance
	instance = new gnani.GnaniAdapter(channel, language, env, (data) => upstream.push(data),
		(message) => client.push(message), (...error) => { errors.push(error); instance.dispose() })
	return { instance, upstream, client, errors }
}

test('provider selection defaults to Sarvam and switches STT/TTS independently', () => {
	for (const channel of ['stt', 'tts']) assert.equal(provider.voiceProvider(env, channel), 'sarvam')
	for (const stt of ['sarvam', 'gnani']) for (const tts of ['sarvam', 'gnani']) {
		const settings = { ...env, VOICE_STT_PROVIDER: stt, VOICE_TTS_PROVIDER: tts }
		assert.equal(provider.voiceProvider(settings, 'stt'), stt)
		assert.equal(provider.voiceProvider(settings, 'tts'), tts)
	}
	assert.equal(provider.voiceProvider({ GNANI_API_KEY: key, VOICE_STT_PROVIDER: 'gnani' }, 'stt'), 'gnani')
	assert.throws(() => provider.voiceProvider({}, 'stt'), /SARVAM_API_KEY/)
	assert.throws(() => provider.voiceProvider({ VOICE_TTS_PROVIDER: 'gnani' }, 'tts'), /GNANI_API_KEY/)
	assert.throws(() => provider.voiceProvider({ ...env, VOICE_STT_PROVIDER: 'other' }, 'stt'), /must be sarvam or gnani/)
	assert.throws(() => provider.voiceProvider({ ...env, VOICE_STT_PROVIDER: 'gnani', GNANI_STT_MODEL: 'bad' }, 'stt'), /GNANI_STT_MODEL/)
})

test('Gnani uses official endpoints, private headers, selected languages and both Prisma models', () => {
	for (const model of ['prisma-v2.5', 'prisma-v3.0']) {
		const config = gnani.gnaniConnection({ ...env, GNANI_STT_MODEL: model }, 'stt', 'hi-IN')
		assert.equal(config.url, 'https://api.vachana.ai/stt/v3/stream')
		assert.equal(config.headers['x-api-key-id'], key)
		assert.equal(config.headers.model, model)
		assert.equal(config.headers.language_code, 'hi-IN')
		assert.equal(config.headers['x-sample-rate'], '16000')
		assert.ok(!config.url.includes(key))
	}
	assert.equal(gnani.gnaniConnection(env, 'tts', 'en-IN').url, 'https://api.vachana.ai/api/v1/tts')
})

test('Gnani STT waits for readiness and normalizes only documented speech events', () => {
	const { instance, client } = adapter()
	assert.throws(() => instance.fromClient({ event: 'audio_input', audio: base64([0, 0]) }), /not ready/)
	for (const message of [{ type: 'connected' }, { type: 'connected' }, { type: 'speech_start' },
		{ type: 'processing' }, { type: 'transcript', text: 'one' }, { type: 'transcript', text: 'two' }]) instance.fromProvider(message)
	assert.deepEqual(client, [{ type: 'proxy.ready', channel: 'stt', sampleRate: 16000 },
		{ event: 'vad.speech_start' }, { event: 'transcript.final', text: 'one' }, { event: 'transcript.final', text: 'two' }])
	assert.ok(!JSON.stringify(client).includes(key))
	instance.dispose()
})

test('Gnani reframes 50 ms capture into exact 32 ms PCM frames without bursting or changing sample order', (t) => {
	t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1000 })
	const { instance, upstream, errors } = adapter()
	t.after(() => instance.dispose())
	instance.connected()
	const input = Buffer.from(Array.from({ length: 16000 }, (_, i) => i % 256))
	for (let packet = 0; packet < 10; packet++) {
		instance.fromClient({ event: 'audio_input', audio: base64(input.subarray(packet * 1600, (packet + 1) * 1600)) })
		const previous = upstream.length
		t.mock.timers.tick(31)
		assert.ok(upstream.length - previous <= 1)
		t.mock.timers.tick(19)
	}
	assert.equal(errors.length, 0)
	assert.ok(upstream.every((frame) => frame.length === 1024))
	const sent = Buffer.concat(upstream)
	assert.deepEqual(sent, input.subarray(0, sent.length))
	assert.equal(sent.length, 15 * 1024)
	instance.dispose()
	t.mock.timers.tick(1000)
	assert.equal(upstream.length, 15)
})

test('Gnani discards stale audio and never shares a previous connection’s buffer', (t) => {
	t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1000 })
	const first = adapter()
	first.instance.connected()
	first.instance.fromClient({ event: 'audio_input', audio: base64(new Uint8Array(1600)) })
	t.mock.timers.tick(250)
	assert.equal(first.errors[0][1], 'AUDIO_BACKLOG')
	const next = adapter()
	next.instance.connected()
	t.mock.timers.tick(64)
	assert.equal(next.upstream.length, 0)
	next.instance.dispose()
})

test('Gnani TTS aggregates odd-boundary PCM chunks into one valid WAV, then signals completion', () => {
	const { instance, upstream, client } = adapter('tts', 'hi-IN')
	instance.connected()
	instance.fromClient({ type: 'text', data: { text: 'first ' } })
	instance.fromClient({ type: 'text', data: { text: 'sentence' } })
	instance.fromClient({ type: 'flush' })
	assert.deepEqual(JSON.parse(upstream[0]), { text: 'first sentence', model: 'timbre-v2.5', voice: 'Nalini',
		language: 'hi-IN', speed: 0.95, audio_config: { sample_rate: 24000, num_channels: 1, sample_width: 2, encoding: 'linear_pcm', container: 'raw' } })
	instance.fromProvider({ type: 'audio', data: { audio: base64([1, 2, 3]), chunk_index: 1 } })
	assert.equal(client.length, 1)
	instance.fromProvider({ type: 'audio', data: { audio: base64([4, 5, 6]), chunk_index: 2 } })
	instance.fromProvider({ type: 'complete', data: { audio: '', is_final: true } })
	const wav = Buffer.from(client[1].data.audio, 'base64')
	assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
	assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
	assert.equal(wav.readUInt32LE(4), wav.length - 8)
	assert.equal(wav.readUInt32LE(24), 24000)
	assert.equal(wav.readUInt16LE(22), 1)
	assert.equal(wav.readUInt16LE(34), 16)
	assert.equal(wav.readUInt32LE(40), 6)
	assert.deepEqual([...wav.subarray(44)], [1, 2, 3, 4, 5, 6])
	assert.deepEqual(client[2], { type: 'event', data: { event_type: 'final' } })
	instance.fromProvider({ type: 'complete', data: { is_final: true } })
	assert.equal(client.length, 3)
	instance.dispose()
})

test('Gnani language selection has a Timbre v2.5 voice for every UI locale', () => {
	for (const language of Object.keys(VOICE_LANGUAGES)) {
		const { instance, upstream } = adapter('tts', language)
		instance.connected()
		instance.fromClient({ type: 'text', data: { text: 'hello' } })
		instance.fromClient({ type: 'flush' })
		const request = JSON.parse(upstream[0])
		assert.equal(request.language, language)
		assert.ok(request.voice)
		instance.dispose()
	}
})

test('Gnani interruption discards buffered TTS; invalid and empty PCM fail safely', () => {
	const { instance, client } = adapter('tts')
	instance.connected()
	instance.fromClient({ type: 'text', data: { text: 'hello' } })
	instance.fromClient({ type: 'flush' })
	assert.throws(() => instance.fromClient({ type: 'text', data: { text: 'overlap' } }), /Invalid speech/)
	instance.fromProvider({ type: 'audio', data: { audio: base64([1, 2]) } })
	instance.dispose()
	instance.fromProvider({ type: 'complete', data: { is_final: true } })
	assert.equal(client.length, 1)
	assert.throws(() => gnani.pcmWav([], 0), /Invalid PCM/)
	assert.throws(() => gnani.pcmWav([new Uint8Array(1)], 1), /Invalid PCM/)
})

class Socket {
	listeners = new Map()
	sent = []
	bufferedAmount = 0
	accept() {}
	send(data) { this.sent.push(data) }
	close() { this.closed = true }
	addEventListener(type, listener) { this.listeners.set(type, listener) }
	emit(type, data) { this.listeners.get(type)?.({ data, code: 1000 }) }
}
function relay(t, upstreamStatus = 101) {
	const originalFetch = globalThis.fetch, originalPair = globalThis.WebSocketPair, originalResponse = globalThis.Response
	const upstream = new Socket(), calls = []
	let server
	globalThis.WebSocketPair = class { constructor() { this[0] = new Socket(); this[1] = server = new Socket() } }
	globalThis.Response = class extends originalResponse {
		constructor(body, init) { if (init?.status === 101) return { status: 101, webSocket: init.webSocket }; super(body, init) }
	}
	globalThis.fetch = async (url, options) => {
		calls.push({ url, options })
		return { status: upstreamStatus, webSocket: upstreamStatus === 101 ? upstream : null, headers: new Headers() }
	}
	t.after(() => { server?.emit('close'); globalThis.fetch = originalFetch; globalThis.WebSocketPair = originalPair; globalThis.Response = originalResponse })
	return { upstream, calls, server: () => server }
}
const request = (channel, language = 'en-IN') => new Request(`https://socratica.test/api/voice?channel=${channel}&language=${language}`,
	{ headers: { Origin: 'https://socratica.test', Upgrade: 'websocket' } })

test('Sarvam STT uses the selected language and relays 50 ms frames and speech events', async (t) => {
	const { upstream, calls, server } = relay(t)
	assert.equal((await voice(request('stt', 'hi-IN'), env)).status, 101)
	const url = new URL(calls[0].url)
	assert.equal(url.origin + url.pathname, 'https://api.sarvam.ai/speech-to-text-realtime/ws')
	assert.equal(url.searchParams.get('model'), 'saaras:v4')
	assert.equal(url.searchParams.get('stream_type'), 'balanced')
	assert.equal(url.searchParams.get('threshold'), '0.5')
	assert.equal(url.searchParams.get('silence_duration_ms'), '1000')
	assert.equal(url.searchParams.get('min_speech_duration_ms'), '350')
	assert.equal(url.searchParams.get('prefix_padding_ms'), '350')
	assert.equal(url.searchParams.get('language_code'), 'hi-IN')
	assert.equal(calls[0].options.headers['Api-Subscription-Key'], key)
	const audio = { event: 'audio_input', audio: base64(new Uint8Array(1600)) }
	server().emit('message', JSON.stringify(audio))
	assert.deepEqual(JSON.parse(upstream.sent[0]), audio)
	for (const event of ['vad.speech_start', 'transcript.partial', 'transcript.final']) {
		const message = JSON.stringify({ event, text: 'question' })
		upstream.emit('message', message)
		assert.equal(server().sent.at(-1), message)
	}
})

test('Sarvam TTS uses the selected language and relays text, audio, and completion', async (t) => {
	const { upstream, calls, server } = relay(t)
	await voice(request('tts', 'hi-IN'), env)
	assert.equal(new URL(calls[0].url).searchParams.get('model'), 'bulbul:v4-flash')
	const config = JSON.parse(upstream.sent[0])
	assert.equal(config.data.language_code, 'hi-IN')
	assert.equal(config.data.speaker, 'ishita_hi_edtech')
	assert.equal(config.data.speech_sample_rate, 24000)
	for (const message of [{ type: 'text', data: { text: 'hello' } }, { type: 'flush' }]) {
		server().emit('message', JSON.stringify(message))
		assert.deepEqual(JSON.parse(upstream.sent.at(-1)), message)
	}
	for (const message of [{ type: 'audio', data: { audio: 'AQI=' } }, { type: 'event', data: { event_type: 'final' } }]) {
		upstream.emit('message', JSON.stringify(message))
		assert.deepEqual(JSON.parse(server().sent.at(-1)), message)
	}
	server().emit('close')
	assert.equal(upstream.closed, true)
})

test('Sarvam preserves custom v3 voices and uses v3 for languages without a Flash persona', async (t) => {
	const { upstream, calls, server } = relay(t)
	for (const [language, options, speaker] of [
		['ml-IN', env, 'shubh'],
		['en-IN', { ...env, SARVAM_TTS_SPEAKER: 'aditya' }, 'aditya'],
		['en-IN', { ...env, SARVAM_TTS_MODEL: 'bulbul:v3' }, 'shubh'],
	]) {
		await voice(request('tts', language), options)
		assert.equal(new URL(calls.at(-1).url).searchParams.get('model'), 'bulbul:v3')
		assert.equal(JSON.parse(upstream.sent.at(-1)).data.speaker, speaker)
		server().emit('close')
	}
})

test('Gnani route readiness, private credentials and connection cleanup', async (t) => {
	const { upstream, calls, server } = relay(t)
	await voice(request('stt'), { GNANI_API_KEY: key, VOICE_STT_PROVIDER: 'gnani' })
	assert.equal(calls[0].options.headers['x-api-key-id'], key)
	assert.equal(server().sent.length, 0)
	upstream.emit('message', JSON.stringify({ type: 'connected' }))
	assert.equal(JSON.parse(server().sent[0]).type, 'proxy.ready')
	upstream.emit('message', JSON.stringify({ type: 'error', message: `bad ${key}` }))
	assert.ok(!server().sent.join('').includes(key))
	assert.equal(upstream.closed, true)
	assert.equal(server().closed, true)
})

test('Gnani handshake errors reach the browser as diagnostics without keys', async (t) => {
	const { server } = relay(t, 401)
	await voice(request('tts'), { GNANI_API_KEY: key, VOICE_TTS_PROVIDER: 'gnani' })
	assert.equal(JSON.parse(server().sent[0]).status, 401)
	assert.equal(JSON.parse(server().sent[0]).retryable, false)
	assert.ok(!server().sent.join('').includes(key))
})

test('voice config validates both selected providers; origin checks apply before Gnani dispatch', async () => {
	const config = () => new Request('https://socratica.test/api/voice/config')
	assert.equal((await voice(config(), { GNANI_API_KEY: key, VOICE_STT_PROVIDER: 'gnani', VOICE_TTS_PROVIDER: 'gnani' })).status, 200)
	assert.equal((await voice(config(), { GNANI_API_KEY: key, VOICE_STT_PROVIDER: 'gnani' })).status, 503)
	assert.equal((await voice(new Request('https://socratica.test/api/voice?channel=stt', { headers: { Origin: 'https://evil.test', Upgrade: 'websocket' } }), env)).status, 403)
})

test('existing playback consumes Gnani WAV, waits for audio drain, orders segments and cancels sources', async (t) => {
	const errors = load('../client/voice/errors.ts')
	const connections = [], sources = [], requests = []
	const originalWebSocket = globalThis.WebSocket
	globalThis.WebSocket = { OPEN: 1 }
	t.after(() => { globalThis.WebSocket = originalWebSocket; speaker.cancel() })
	const { SarvamSpeaker } = load('../client/voice/SarvamSpeaker.ts', {
		'./errors': errors,
		'./socket': { openVoiceSocket(_channel, language, receive) {
			const instance = new gnani.GnaniAdapter('tts', language, env, (data) => {
				requests.push(JSON.parse(data))
				instance.fromProvider({ type: 'audio', data: { audio: base64([0, 64, 0, 192]) } })
				instance.fromProvider({ type: 'complete', data: { is_final: true } })
			}, (message) => { if (message.type !== 'proxy.ready') receive(message) }, (message) => assert.fail(message))
			instance.connected()
			const socket = { readyState: 1, send: (data) => instance.fromClient(JSON.parse(data)) }
			const connection = { socket, ready: Promise.resolve(socket), close() { this.closed = true; instance.dispose() } }
			connections.push(connection)
			return connection
		} },
	})
	const context = {
		state: 'running', currentTime: 0, destination: {}, resume: async () => {},
		addEventListener() {}, removeEventListener() {},
		createBuffer(channels, count, rate) {
			assert.equal(channels, 1); assert.equal(rate, 24000)
			const samples = new Float32Array(count)
			return { duration: count / rate, getChannelData: () => samples }
		},
		createBufferSource() {
			const source = { connect() {}, disconnect() {}, start(at) { this.startedAt = at }, stop() { this.stopped = true } }
			sources.push(source)
			return source
		},
	}
	const speaker = new SarvamSpeaker(context, 'en-IN', (error) => assert.fail(error.message))
	let finished = false
	const playing = speaker.speak('A complete sentence. '.repeat(40)).then(() => { finished = true })
	await new Promise(setImmediate)
	assert.equal(requests.length, 1)
	assert.equal(finished, false)
	assert.equal(sources[0].startedAt, 0.4)
	assert.deepEqual([...sources[0].buffer.getChannelData(0)], [0.5, -0.5])
	sources[0].onended()
	await new Promise(setImmediate)
	assert.equal(requests.length, 2)
	assert.equal(connections[0].closed, true)
	assert.equal(finished, false)
	speaker.cancel()
	await playing
	assert.equal(sources[1].stopped, true)
	assert.equal(connections[1].closed, true)
})
