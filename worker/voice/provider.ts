import type { Environment } from '../environment'

export function voiceProvider(env: Environment, channel: 'stt' | 'tts') {
	const provider = (channel === 'stt' ? env.VOICE_STT_PROVIDER : env.VOICE_TTS_PROVIDER) ?? 'sarvam'
	if (provider !== 'sarvam' && provider !== 'gnani') throw new Error(`VOICE_${channel.toUpperCase()}_PROVIDER must be sarvam or gnani.`)
	const key = provider === 'sarvam' ? 'SARVAM_API_KEY' : 'GNANI_API_KEY'
	if (!env[key]) throw new Error(`${key} is not configured on the server.`)
	if (provider === 'gnani' && channel === 'stt' && env.GNANI_STT_MODEL && !['prisma-v2.5', 'prisma-v3.0'].includes(env.GNANI_STT_MODEL)) {
		throw new Error('GNANI_STT_MODEL must be prisma-v2.5 or prisma-v3.0.')
	}
	return provider
}
