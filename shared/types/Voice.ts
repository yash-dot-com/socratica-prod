export const VOICE_LANGUAGES = {
	'en-IN': 'English', 'hi-IN': 'Hindi', 'mr-IN': 'Marathi',
	'ta-IN': 'Tamil', 'te-IN': 'Telugu', 'kn-IN': 'Kannada',
	'ml-IN': 'Malayalam', 'bn-IN': 'Bengali', 'gu-IN': 'Gujarati', 'pa-IN': 'Punjabi',
} as const
export type VoiceLanguage = keyof typeof VOICE_LANGUAGES
export function isVoiceLanguage(value: string): value is VoiceLanguage {
	return Object.prototype.hasOwnProperty.call(VOICE_LANGUAGES, value)
}
export interface VoiceState {
	active: boolean
	muted: boolean
	phase: 'off' | 'connecting' | 'listening' | 'hearing' | 'queued' | 'thinking' | 'speaking' | 'error'
	language: VoiceLanguage
	partial: string
	lastTranscript: string
	error: string | null
	question?: { id: string; text: string; status: 'queued' | 'working' | 'answered' | 'failed'; receivedAt: number; slow?: boolean }
}
export interface LessonNarrator {
	speak(text: string, options?: SpeechPlaybackOptions): Promise<void>
	cancel(): void
}

export interface SpeechPlaybackOptions {
	/** Character boundary of the last completely played segment. */
	startOffset?: number
	onProgress?(completedOffset: number): void
}
