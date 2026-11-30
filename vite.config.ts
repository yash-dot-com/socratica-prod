import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'url'
import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { zodLocalePlugin } from './scripts/vite-zod-locale-plugin.js'
import { desktopTutorDev } from './scripts/vite-desktop-tutor.mjs'
import { localConnections } from './scripts/vite-local-connections.mjs'
import { componentRegistry } from './scripts/component-registry.mjs'

// https://vitejs.dev/config/
export default defineConfig(({ mode, command, isPreview }) => {
	const tutor = mode === 'desktop' && command === 'serve' && !isPreview ? desktopTutorDev() : undefined
	let onboardingPreview = false
	return {
		cacheDir: mode === 'desktop' ? 'node_modules/.vite-desktop' : 'node_modules/.vite',
		resolve: { alias: { '@': fileURLToPath(new URL('./client', import.meta.url)) } },
		server: {
			fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.dev.vars*', '**/.socratica-mcp.json'] },
			watch: { ignored: ['**/src-tauri/**'] },
		},
		build: {
			rolldownOptions: {
				input: {
					app: fileURLToPath(new URL('./index.html', import.meta.url)),
					components: fileURLToPath(new URL('./components/index.html', import.meta.url)),
				},
			},
		},
		plugins: [
			componentRegistry(),
			{
				name: 'workspace-loading',
				configResolved({ env }) {
					onboardingPreview = env.DEV || (env.MODE === 'desktop' && env.VITE_PREVIEW_ONBOARDING === '1')
				},
				transformIndexHtml: {
					order: 'post',
					handler(html) {
						const styles = readFileSync(new URL('./client/workspace-loading.css', import.meta.url), 'utf8')
						const markup = readFileSync(new URL('./client/workspace-loading.html', import.meta.url), 'utf8')
						return html
							.replace('<!-- workspace-loading.css -->', () => `<style>${styles}</style>`)
							.replace('<!-- workspace-loading.html -->', () => markup)
							.replace('<!-- onboarding-startup -->', onboardingPreview
								? '<div id="onboarding" class="onboarding-startup" role="status" aria-label="Loading onboarding"></div>'
								: '')
					},
				},
			},
			...(mode === 'desktop' ? [tutor?.plugin ?? localConnections()] : []),
			zodLocalePlugin(fileURLToPath(new URL('./scripts/zod-locales-shim.js', import.meta.url))),
			cloudflare(tutor ? { config: { vars: tutor.vars } } : undefined),
			react(),
			tailwindcss(),
		],
	}
})
