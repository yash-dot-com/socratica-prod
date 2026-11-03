export interface Environment {
	AGENT_DURABLE_OBJECT: DurableObjectNamespace
	OPENAI_API_KEY: string
	ANTHROPIC_API_KEY: string
	GOOGLE_API_KEY: string
	SARVAM_API_KEY?: string
	SARVAM_STT_MODEL?: string
	SARVAM_TTS_MODEL?: string
	SARVAM_TTS_SPEAKER?: string
}
