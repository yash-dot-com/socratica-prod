import { fileURLToPath } from 'url'
import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { zodLocalePlugin } from './scripts/vite-zod-locale-plugin.js'
import { localConnections } from './scripts/vite-local-connections.mjs'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
	return {
		resolve: { alias: { '@': fileURLToPath(new URL('./client', import.meta.url)) } },
		server: {
			fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.dev.vars*', '**/.socratica-mcp.json'] },
			watch: { ignored: ['**/src-tauri/**'] },
		},
		plugins: [
			...(mode === 'desktop' ? [localConnections()] : []),
			zodLocalePlugin(fileURLToPath(new URL('./scripts/zod-locales-shim.js', import.meta.url))),
			cloudflare(),
			react(),
			tailwindcss(),
		],
	}
})
