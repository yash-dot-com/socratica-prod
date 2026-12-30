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
const windows = process.platform === 'win32'
if (process.platform !== 'darwin' && !windows) throw new Error('Standalone bundles are supported on macOS and Windows.')
const suffix = windows ? '.exe' : ''
const host = execFileSync('rustc', ['--print', 'host-tuple'], { encoding: 'utf8' }).trim()
const worker = require('workerd').default
const node = await realpath(process.execPath)
const nodeLicense = join(windows ? dirname(node) : dirname(dirname(node)), 'LICENSE')
const nodeSidecar = join(binaries, `socratica-node-${host}${suffix}`)
const workerSidecar = join(binaries, `socratica-workerd-${host}${suffix}`)
await mkdir(binaries, { recursive: true })
await rm(runtime, { recursive: true, force: true })
await mkdir(runtime)
await Promise.all([
	cp(node, nodeSidecar),
	cp(worker, workerSidecar),
	cp(join(root, 'dist/client'), join(runtime, 'client'), { recursive: true, filter: source => !source.endsWith('/.assetsignore') }),
	cp(join(root, 'dist/agent_template/index.js'), join(runtime, 'index.js')),
	cp(join(root, 'scripts/desktop-runtime.mjs'), join(runtime, 'desktop-runtime.mjs')),
	cp(join(root, 'scripts/desktop-codex.mjs'), join(runtime, 'desktop-codex.mjs')),
	cp(join(root, 'scripts/desktop-antigravity.mjs'), join(runtime, 'desktop-antigravity.mjs')),
	cp(join(root, 'scripts/desktop-claude.mjs'), join(runtime, 'desktop-claude.mjs')),
	cp(join(root, 'scripts/desktop-tutor.mjs'), join(runtime, 'desktop-tutor.mjs')),
	cp(join(root, 'scripts/desktop-discovery.mjs'), join(runtime, 'desktop-discovery.mjs')),
	cp(join(root, 'scripts/desktop-settings.mjs'), join(runtime, 'desktop-settings.mjs')),
	cp(join(root, 'scripts/vite-local-connections.mjs'), join(runtime, 'vite-local-connections.mjs')),
	cp(join(root, 'scripts/local-mcp.mjs'), join(runtime, 'local-mcp.mjs')),
	cp(join(root, 'scripts/desktop-worker.capnp'), join(runtime, 'worker.capnp')),
	cp(nodeLicense, join(runtime, 'NODE-LICENSE.txt')),
	cp(join(root, 'LICENSE'), join(runtime, 'SOCRATICA-LICENSE.txt')),
	cp(join(root, 'LICENSE.md'), join(runtime, 'TLDRAW-STARTER-LICENSE.txt')),
	cp(join(root, 'scripts/tldraw-SDK-LICENSE.txt'), join(runtime, 'TLDRAW-SDK-LICENSE.txt')),
])
const workerdLicense = join(root, 'scripts/workerd-LICENSE.txt')
await cp(workerdLicense, join(runtime, 'WORKERD-LICENSE.txt'))
// The copy above selects only public assets and executable code. Never stage .dev.vars.
if (!windows) await Promise.all([chmod(nodeSidecar, 0o755), chmod(workerSidecar, 0o755)])
