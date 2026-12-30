import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export const providerKeys = {
	openai: 'OPENAI_API_KEY', anthropic: 'ANTHROPIC_API_KEY', google: 'GOOGLE_API_KEY',
	sarvam: 'SARVAM_API_KEY', gnani: 'GNANI_API_KEY',
}
const workerVariables = [...Object.values(providerKeys), 'VOICE_STT_PROVIDER', 'VOICE_TTS_PROVIDER',
	'SARVAM_STT_MODEL', 'SARVAM_TTS_MODEL', 'SARVAM_TTS_SPEAKER', 'GNANI_STT_MODEL', 'GNANI_TTS_VOICE']
export const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

export async function readOptional(path) {
	try { return await readFile(path, 'utf8') }
	catch (error) {
		if (error.code === 'ENOENT') return ''
		throw error
	}
}

export async function readObject(path) {
	const raw = await readOptional(path)
	const value = raw ? JSON.parse(raw) : {}
	if (!isObject(value)) throw new Error('Expected a local settings object.')
	return value
}

export function workerEnvironment(settings, environment = process.env) {
	return Object.fromEntries(workerVariables.flatMap(name => {
		const value = settings[name] ?? environment[name]
		return typeof value === 'string' && value ? [[name, value]] : []
	}))
}

export async function writePrivateObject(directory, filename, value) {
	await mkdir(directory, { recursive: true, mode: 0o700 })
	const temporary = join(directory, `.${randomUUID()}.tmp`)
	try {
		await writeFile(temporary, JSON.stringify(value) + '\n', { mode: 0o600, flag: 'wx' })
		await rename(temporary, join(directory, filename))
	} finally { await rm(temporary, { force: true }) }
}

export function editKey(settings, provider, input) {
	if (typeof provider !== 'string' || !Object.hasOwn(providerKeys, provider) || typeof input !== 'string') {
		throw new Error('Choose a provider and enter its API key.')
	}
	const key = input.trim()
	if (key.length > 1024 || /[^\x21-\x7e]/.test(key)) throw new Error('Enter an API key without spaces.')
	// An empty value explicitly disables this desktop key, even when a shell exports one.
	return { ...settings, [providerKeys[provider]]: key }
}

// Keep CLI access independent from provider keys and the CLI's own account login.
export function createCliConnectionStore(directory) {
	const filename = 'cli-connections.json'
	const read = () => readObject(join(directory, filename))
	let pending = Promise.resolve()
	function update(patch) {
		const result = pending.then(async () => {
			const next = { ...await read(), ...patch }
			await writePrivateObject(directory, filename, next)
			return next
		})
		pending = result.catch(() => {})
		return result
	}
	return {
		read,
		setCodexModel(model) {
			return update({ codexModel: model })
		},
		set(provider, connected) {
			if (!['codex', 'claude', 'antigravity'].includes(provider) || typeof connected !== 'boolean') {
				throw new Error('Choose a supported CLI connection.')
			}
			return update({ [provider]: connected })
		},
	}
}
