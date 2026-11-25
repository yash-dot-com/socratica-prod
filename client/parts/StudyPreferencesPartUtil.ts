import type { StudyPreferencesPart } from '../../shared/schema/PromptPartDefinitions'
import { readStudyPreferences } from '../notebooks/studyPreferences'
import { PromptPartUtil, registerPromptPartUtil } from './PromptPartUtil'

export const StudyPreferencesPartUtil = registerPromptPartUtil(
	class StudyPreferencesPartUtil extends PromptPartUtil<StudyPreferencesPart> {
		static override type = 'studyPreferences' as const
		override getPart(): StudyPreferencesPart {
			return { type: 'studyPreferences', preferences: readStudyPreferences() }
		}
	}
)
