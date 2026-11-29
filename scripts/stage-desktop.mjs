import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { chmod, cp, mkdir, realpath, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = fileURLToPath(new URL('..', import.meta.url))
const tauri = join(root, 'src-tauri')
const runtime = join(tauri, 'desktop-runtime')
const binaries = join(tauri, 'binaries')
if (process.platform !== 'darwin') throw new Error('The standalone bundle is currently configured for macOS.')
const host = execFileSync('rustc', ['--print', 'host-tuple'], { encoding: 'utf8' }).trim()
const worker = require('workerd').default
const node = await realpath(process.execPath)
await mkdir(binaries, { recursive: true })
await rm(runtime, { recursive: true, force: true })
await mkdir(runtime)
await Promise.all([
	cp(node, join(binaries, `socratica-node-${host}`)),
	cp(worker, join(binaries, `socratica-workerd-${host}`)),
	cp(join(root, 'dist/client'), join(runtime, 'client'), { recursive: true, filter: source => !source.endsWith('/.assetsignore') }),
	cp(join(root, 'dist/agent_template/index.js'), join(runtime, 'index.js')),
	cp(join(root, 'scripts/desktop-runtime.mjs'), join(runtime, 'desktop-runtime.mjs')),
	cp(join(root, 'scripts/desktop-codex.mjs'), join(runtime, 'desktop-codex.mjs')),
	cp(join(root, 'scripts/desktop-claude.mjs'), join(runtime, 'desktop-claude.mjs')),
	cp(join(root, 'scripts/desktop-tutor.mjs'), join(runtime, 'desktop-tutor.mjs')),
	cp(join(root, 'scripts/desktop-discovery.mjs'), join(runtime, 'desktop-discovery.mjs')),
	cp(join(root, 'scripts/desktop-settings.mjs'), join(runtime, 'desktop-settings.mjs')),
	cp(join(root, 'scripts/vite-local-connections.mjs'), join(runtime, 'vite-local-connections.mjs')),
	cp(join(root, 'scripts/local-mcp.mjs'), join(runtime, 'local-mcp.mjs')),
	cp(join(root, 'scripts/desktop-worker.capnp'), join(runtime, 'worker.capnp')),
	cp(join(dirname(dirname(node)), 'LICENSE'), join(runtime, 'NODE-LICENSE.txt')),
])
const workerdLicense = join(root, 'scripts/workerd-LICENSE.txt')
await cp(workerdLicense, join(runtime, 'WORKERD-LICENSE.txt'))
// The copy above selects only public assets and executable code. Never stage .dev.vars.
await chmod(join(binaries, `socratica-node-${host}`), 0o755)
await chmod(join(binaries, `socratica-workerd-${host}`), 0o755)
