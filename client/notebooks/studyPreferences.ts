import { parseStudyPreferences, type StudyPreferences } from '../../shared/types/StudyPreferences'

export const STUDY_PREFS_KEY = 'socratica:study-preferences:v1'

export function readStudyPreferences(): StudyPreferences | null {
	try { return parseStudyPreferences(JSON.parse(localStorage.getItem(STUDY_PREFS_KEY) ?? 'null')) }
	catch { return null }
}

export function saveStudyPreferences(preferences: StudyPreferences) {
	localStorage.setItem(STUDY_PREFS_KEY, JSON.stringify(preferences))
}
