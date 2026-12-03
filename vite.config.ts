import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'url'
import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { zodLocalePlugin } from './scripts/vite-zod-locale-plugin.js'
import { desktopTutorDev } from './scripts/vite-desktop-tutor.mjs'
import { localConnections } from './scripts/vite-local-connections.mjs'

// https://vitejs.dev/config/
export default defineConfig(({ mode, command, isPreview }) => {
	const tutor = mode === 'desktop' && command === 'serve' && !isPreview ? desktopTutorDev() : undefined
	return {
		cacheDir: mode === 'desktop' ? 'node_modules/.vite-desktop' : 'node_modules/.vite',
		optimizeDeps: { exclude: ['@tldraw/assets/imports.vite'] },
		resolve: { alias: { '@': fileURLToPath(new URL('./client', import.meta.url)) } },
		server: {
			fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.dev.vars*', '**/.socratica-mcp.json'] },
			watch: { ignored: ['**/src-tauri/**'] },
		},
		plugins: [
			{
				name: 'workspace-loading',
				// Serve the local app shell even while the tutor worker is restarting.
				configureServer(server) {
					server.middlewares.use(async (request, response, next) => {
						const url = request.url ?? '/'
						const path = url.split('?')[0]
						if (request.method !== 'GET' || (path !== '/' && path !== '/index.html')) return next()
						try {
							const source = readFileSync(new URL('./index.html', import.meta.url), 'utf8')
							const html = await server.transformIndexHtml(url, source)
							response.setHeader('Content-Type', 'text/html; charset=utf-8')
							response.setHeader('Cache-Control', 'no-cache')
							response.end(html)
						} catch (error) { next(error) }
					})
				},
				transformIndexHtml: {
					order: 'post',
					handler(html) {
						const styles = readFileSync(new URL('./client/workspace-loading.css', import.meta.url), 'utf8')
						const markup = readFileSync(new URL('./client/workspace-loading.html', import.meta.url), 'utf8')
						return html
							.replace('<!-- workspace-loading.css -->', () => `<style>${styles}</style>`)
							.replace('<!-- workspace-loading.html -->', () => markup)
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
