export interface Environment {
	AGENT_DURABLE_OBJECT: DurableObjectNamespace
	OPENAI_API_KEY: string
	ANTHROPIC_API_KEY: string
	GOOGLE_API_KEY: string
	DESKTOP_TUTOR?: Fetcher
	DESKTOP_TUTOR_TOKEN?: string
	DESKTOP_WORKER_TOKEN?: string
	DESKTOP_TUTOR_DEV_ORIGIN?: string
	SARVAM_API_KEY?: string
	SARVAM_STT_MODEL?: string
	SARVAM_TTS_MODEL?: string
	SARVAM_TTS_SPEAKER?: string
	VOICE_STT_PROVIDER?: 'sarvam' | 'gnani'
	VOICE_TTS_PROVIDER?: 'sarvam' | 'gnani'
	GNANI_API_KEY?: string
	GNANI_STT_MODEL?: 'prisma-v2.5' | 'prisma-v3.0'
	GNANI_TTS_VOICE?: string
}
