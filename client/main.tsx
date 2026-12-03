import React from 'react'
import ReactDOM from 'react-dom/client'
import { isEmbeddedLesson } from './landing/lessonRoute'

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement)

async function start() {
	if (document.documentElement.hasAttribute('data-landing')) {
		document.querySelector('.workspace-loading')?.remove()
		const { default: LandingPage } = await import('./landing/LandingPage')
		root.render(<React.StrictMode><LandingPage /></React.StrictMode>)
	} else if (document.documentElement.hasAttribute('data-notebook-library')) {
		document.querySelector('.workspace-loading')?.remove()
		const { NotebookLibrary } = await import('./components/NotebookLibrary')
		const openNotebook = (id: string) => {
			const url = new URL(location.href)
			url.searchParams.set('workspace', '')
			url.searchParams.set('notebook', id)
			location.assign(url.href)
		}
		root.render(<React.StrictMode><NotebookLibrary onOpenNotebook={openNotebook} /></React.StrictMode>)
	} else {
		document.documentElement.toggleAttribute('data-embedded-lesson', isEmbeddedLesson)
		const [{ default: App }] = await Promise.all([import('./App'), import('./index.css')])
		root.render(<React.StrictMode><App /></React.StrictMode>)
	}
}

void start()
