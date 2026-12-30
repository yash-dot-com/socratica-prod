import { useSyncExternalStore } from 'react'

const compactSidebar = window.matchMedia('(width < 60rem)')

function subscribe(listener: () => void) {
	compactSidebar.addEventListener('change', listener)
	return () => compactSidebar.removeEventListener('change', listener)
}

export function useIsMobile() {
	return useSyncExternalStore(subscribe, () => compactSidebar.matches)
}
