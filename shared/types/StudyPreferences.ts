export const LEVELS = [
	{ id: 'elementary', label: 'Elementary' },
	{ id: 'middle', label: 'Middle school' },
	{ id: 'high', label: 'High school' },
	{ id: 'advanced', label: 'University & beyond' },
	{ id: 'flexible', label: 'Adaptive' },
] as const
export const APPROACHES = [
	{ id: 'examples', label: 'Worked examples', description: 'Start with a concrete example.' },
	{ id: 'visual', label: 'Visual explanations', description: 'Start with a useful diagram.' },
	{ id: 'guided', label: 'Guided practice', description: 'Start with a hint or question.' },
] as const
export const DIAGRAM_STYLES = [
	{ id: 'sketch', label: 'Hand-drawn' },
	{ id: 'clean', label: 'Serif & dotted' },
	{ id: 'color', label: 'Color-coded' },
] as const

export interface StudyPreferences {
	level: typeof LEVELS[number]['id']
	approach: typeof APPROACHES[number]['id'] | 'flexible'
	diagrams: typeof DIAGRAM_STYLES[number]['id']
}
export const DEFAULT_STUDY_PREFERENCES: StudyPreferences = { level: 'flexible', approach: 'flexible', diagrams: 'sketch' }

export function getDiagramDrawingStyle(diagrams = DEFAULT_STUDY_PREFERENCES.diagrams) {
	return diagrams === 'sketch'
		? { font: 'draw', dash: 'draw' } as const
		: { font: 'serif', dash: 'dotted' } as const
}

export function parseStudyPreferences(value: unknown): StudyPreferences | null {
	if (!value || typeof value !== 'object') return null
	const { level, approach, diagrams } = value as Partial<StudyPreferences>
	if (!LEVELS.some(option => option.id === level) ||
		!(approach === 'flexible' || APPROACHES.some(option => option.id === approach)) ||
		!DIAGRAM_STYLES.some(option => option.id === diagrams)) return null
	return { level, approach, diagrams } as StudyPreferences
}

const levelGuidance: Record<StudyPreferences['level'], string> = {
	elementary: 'Use familiar objects, short sentences and one new idea at a time. Explain new terms with concrete examples.',
	middle: 'Connect the idea to familiar examples, then introduce the important vocabulary and one short practice question.',
	high: 'Use subject vocabulary, units and worked steps. Explain the reasoning between steps.',
	advanced: 'Use precise terminology and show relevant assumptions, derivations and limits.',
	flexible: '',
}
const approachGuidance: Record<StudyPreferences['approach'], string> = {
	examples: 'Start a new explanation with one concrete or worked example before generalizing.',
	visual: 'Start with a small, useful visual when spatial structure, motion or change clarifies the idea. Explain it alongside the drawing.',
	guided: 'Offer one hint or guiding question at a time and leave room for the learner to answer. Give a direct explanation when asked.',
	flexible: '',
}
const diagramGuidance: Record<StudyPreferences['diagrams'], string> = {
	sketch: 'Draw recognizable objects with sketch-style strokes. Give the main parts bright marker colors, keep the same color for repeated parts and leave space around ink labels.',
	clean: 'Use straight connectors with the board’s dotted strokes and serif labels. Keep the palette mostly neutral and use one accent for the main relationship.',
	color: 'Keep the board’s dotted strokes and serif labels. Use up to two purposeful accent colors to group related parts. Pair each color with a label or position cue and keep its role consistent across steps.',
}

export function studyGuidance(value: unknown): string[] {
	const preferences = parseStudyPreferences(value)
	if (!preferences) return []
	return [
		'Use these optional learning preferences when they help. The learner’s current wording and explicit request take precedence. Apply diagram styling only to new diagram work. Keep accessible labels and native math typesetting.',
		levelGuidance[preferences.level], approachGuidance[preferences.approach], diagramGuidance[preferences.diagrams],
	].filter(Boolean)
}
