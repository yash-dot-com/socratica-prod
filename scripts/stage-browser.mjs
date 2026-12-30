import { chmod, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const web = join(root, '.browser-dist', 'web')
const out = join(root, '.browser-dist', 'package')
const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8'))
const version = JSON.parse(await readFile(join(root, 'src-tauri/tauri.conf.json'), 'utf8')).version
const copy = (source, target) => cp(join(root, source), join(out, target))
await rm(out, { recursive: true, force: true })
await mkdir(join(out, 'client'), { recursive: true })

// Explicit allowlist. Never package the repo, Worker bindings, dev settings or native app.
const scripts = ['socratica', 'desktop-runtime', 'desktop-discovery', 'desktop-codex', 'desktop-claude',
	'desktop-antigravity', 'desktop-tutor', 'desktop-settings', 'vite-local-connections', 'local-mcp']
await Promise.all([
	...scripts.map(name => copy(`scripts/${name}.mjs`, `${name}.mjs`)),
	copy('scripts/desktop-worker.capnp', 'worker.capnp'),
	copy('LICENSE', 'LICENSE'),
	copy('public/fonts/Nunito-OFL.txt', 'Nunito-OFL.txt'),
	copy('node_modules/@fontsource-variable/inter/LICENSE', 'Inter-OFL.txt'),
	copy('LICENSE.md', 'TLDRAW-STARTER-LICENSE.txt'),
	copy('scripts/tldraw-SDK-LICENSE.txt', 'TLDRAW-SDK-LICENSE.txt'),
	copy('scripts/workerd-LICENSE.txt', 'WORKERD-LICENSE.txt'),
	copy('docs/browser.md', 'README.md'),
	cp(join(web, 'agent_template/index.js'), join(out, 'index.js')),
	...['assets', 'index.html', 'fonts/nunito-latin.woff2', 'favicon.ico'].map(asset =>
		cp(join(web, 'client', asset), join(out, 'client', asset), { recursive: true, filter: file => !file.endsWith('.map') })),
])
await chmod(join(out, 'socratica.mjs'), 0o755)
await writeFile(join(out, 'package.json'), JSON.stringify({
	name: 'socratica',
	version,
	repository: { type: 'git', url: 'git+https://github.com/yash-dot-com/socratica-prod.git' },
	homepage: 'https://socratica-v0.vercel.app',
	description: 'Run the Socratica visual tutor locally in your browser',
	type: 'module',
	bin: { socratica: './socratica.mjs' },
	engines: { node: '>=22.12.0' },
	license: 'SEE LICENSE IN LICENSE',
	dependencies: { workerd: lock.packages['node_modules/workerd'].version },
}, null, 2) + '\n')
