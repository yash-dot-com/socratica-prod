import { useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'

function subscribeToHash(listener: () => void) {
	window.addEventListener('hashchange', listener)
	return () => window.removeEventListener('hashchange', listener)
}

export function useOnboardingRoute() {
	return useSyncExternalStore(subscribeToHash, () => window.location.hash === '#onboarding')
}

export function OnboardingLoading() {
	return useOnboardingRoute()
		? createPortal(<div className="onboarding-loading" aria-hidden="true" />, document.body)
		: null
}
