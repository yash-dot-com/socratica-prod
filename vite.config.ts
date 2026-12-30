import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'url'
import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { zodLocalePlugin } from './scripts/vite-zod-locale-plugin.js'
import { desktopTutorDev } from './scripts/vite-desktop-tutor.mjs'
import { localConnections } from './scripts/vite-local-connections.mjs'

const launcherPackage = process.env.SOCRATICA_USE_ARCHIVE === '1'
	? 'https://socratica-v0.vercel.app/socratica.tgz'
	: 'socratica'

// Serve only the allowlisted npm distribution, never the source tree or local settings.
function browserDownload(): import('vite').Plugin {
	const readArchive = () => {
		const dir = new URL('./.browser-dist/', import.meta.url)
		const { name, version } = JSON.parse(readFileSync(new URL('package/package.json', dir), 'utf8'))
		return readFileSync(new URL(`${name}-${version}.tgz`, dir))
	}
	const instructions = readFileSync(new URL('./client/landing/agent-setup.txt', import.meta.url), 'utf8')
	const guide = '# Socratica browser launcher\n\n' + instructions.replace('{{command}}', `npx --yes ${launcherPackage}`)
	return {
		name: 'socratica-browser-download',
		configureServer(server) {
			server.middlewares.use('/llms.txt', (_, res) => {
				res.setHeader('Content-Type', 'text/plain; charset=utf-8')
				res.end(guide)
			})
			server.middlewares.use('/socratica.tgz', (_, res) => {
				try {
					const archive = readArchive()
					res.setHeader('Content-Type', 'application/gzip')
					res.end(archive)
				} catch {
					res.writeHead(503).end('Run npm run browser:pack to prepare the local launcher.')
				}
			})
		},
		generateBundle() {
			if (this.environment.name !== 'client') return
			this.emitFile({ type: 'asset', fileName: 'socratica.tgz', source: readArchive() })
			this.emitFile({ type: 'asset', fileName: 'llms.txt', source: guide })
		},
	}
}

// https://vitejs.dev/config/
export default defineConfig(({ mode, command, isPreview }) => {
	const tutor = mode === 'desktop' && command === 'serve' && !isPreview ? desktopTutorDev() : undefined
	let onboardingPreview = false
	return {
		define: { 'import.meta.env.VITE_SOCRATICA_PACKAGE': JSON.stringify(launcherPackage) },
		environments: mode === 'desktop' ? undefined : {
			client: { build: { rolldownOptions: { input: ['index.html', 'app.html'] } } },
		},
		cacheDir: mode === 'desktop' ? 'node_modules/.vite-desktop' : 'node_modules/.vite',
		resolve: { alias: { '@': fileURLToPath(new URL('./client', import.meta.url)) } },
		server: {
			fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.dev.vars*', '**/.socratica-mcp.json'] },
			watch: { ignored: ['**/src-tauri/**'] },
		},
		plugins: [
			mode !== 'desktop' && browserDownload(),
			mode === 'desktop' && {
				name: 'desktop-entry',
				transformIndexHtml: {
					order: 'pre',
					handler: () => readFileSync(new URL('./app.html', import.meta.url), 'utf8'),
				},
			},
			{
				name: 'workspace-loading',
				configResolved({ env }) {
					onboardingPreview = env.DEV || (env.MODE === 'desktop' && env.VITE_PREVIEW_ONBOARDING === '1')
				},
				transformIndexHtml: {
					order: 'post',
					handler(html) {
						if (!html.includes('<!-- workspace-loading.html -->')) return html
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
