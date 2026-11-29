import { useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'

export const onboardingPreviewEnabled = import.meta.env.DEV ||
	(import.meta.env.MODE === 'desktop' && import.meta.env.VITE_PREVIEW_ONBOARDING === '1')

function subscribeToHash(listener: () => void) {
	window.addEventListener('hashchange', listener)
	return () => window.removeEventListener('hashchange', listener)
}

export function useOnboardingPreview() {
	return useSyncExternalStore(subscribeToHash, () => onboardingPreviewEnabled && window.location.hash === '#onboarding')
}

export function OnboardingLoading() {
	return useOnboardingPreview()
		? createPortal(<div className="onboarding-loading" aria-hidden="true" />, document.body)
		: null
}
