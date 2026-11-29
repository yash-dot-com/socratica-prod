import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { applyAppearance, readAppearance } from './appearance'
import './index.css'

applyAppearance(readAppearance())

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
	<React.StrictMode>
		<App />
	</React.StrictMode>
)
