import { execFileSync } from 'node:child_process'
import { access, copyFile, cp, mkdir, mkdtemp, readFile, realpath, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const root = fileURLToPath(new URL('../../', import.meta.url))
const require = createRequire(import.meta.url)
const { values } = parseArgs({ options: {
	shell: { type: 'string' }, nsis: { type: 'string' },
	webview2: { type: 'string' }, output: { type: 'string' },
} })

if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('Use a Windows x64 Node.js build.')
// Supply either a locally built Tauri shell or the launcher from the official Windows release.
const shell = resolve(values.shell ?? join(root, 'src-tauri/target/release/socratica.exe'))
await access(shell).catch(() => { throw new Error('Build the Socratica Tauri launcher or pass --shell with a released socratica.exe.') })
const compiler = values.nsis ?? 'makensis.exe'
const csc = join(process.env.SystemRoot, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe')
const bootstrapper = values.webview2 && resolve(values.webview2)
if (bootstrapper) await access(bootstrapper)
const { version } = JSON.parse(await readFile(join(root, 'src-tauri/tauri.conf.json'), 'utf8'))
const output = resolve(values.output ?? join(root, 'dist', 'windows', 'Socratica-' + version + '-Windows-x64-Setup.exe'))

const scratchRoot = await realpath(tmpdir())
const work = await mkdtemp(join(scratchRoot, 'socratica-win-build-'))
const build = join(work, 'build')
const stage = join(work, 'app')
const runtime = join(stage, 'desktop-runtime')
const installer = join(work, 'Socratica-Setup.exe')

try {
	execFileSync(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'build', '--mode', 'desktop', '--outDir', build],
		{ cwd: root, stdio: 'inherit', windowsHide: true })

	await mkdir(runtime, { recursive: true })
	// Copy just the public client and the compiled worker. The worker's build directory also contains deployment settings.
	const localNodeLicense = join(dirname(process.execPath), 'LICENSE')
	let nodeLicense
	try {
		nodeLicense = await readFile(localNodeLicense)
	} catch (error) {
		if (error.code !== 'ENOENT') throw error
		const response = await fetch('https://raw.githubusercontent.com/nodejs/node/' + process.version + '/LICENSE')
		if (!response.ok) throw new Error('Could not read the license for bundled Node.js ' + process.version)
		nodeLicense = Buffer.from(await response.arrayBuffer())
	}
	const files = [
		[shell, join(stage, 'socratica.exe')],
		[process.execPath, join(runtime, 'node.exe')],
		[require('workerd').default, join(stage, 'socratica-workerd.exe')],
		[join(build, 'agent_template/index.js'), join(runtime, 'index.js')],
		[join(root, 'scripts/desktop-worker.capnp'), join(runtime, 'worker.capnp')],
		[join(root, 'LICENSE'), join(runtime, 'SOCRATICA-LICENSE.txt')],
		[join(root, 'LICENSE.md'), join(runtime, 'TLDRAW-STARTER-LICENSE.txt')],
		[join(root, 'node_modules/tldraw/LICENSE.md'), join(runtime, 'TLDRAW-SDK-LICENSE.txt')],
		[join(root, 'scripts/workerd-LICENSE.txt'), join(runtime, 'WORKERD-LICENSE.txt')],
	]
	for (const name of ['desktop-runtime', 'desktop-claude', 'desktop-codex', 'desktop-settings',
		'desktop-discovery', 'desktop-tutor', 'vite-local-connections', 'local-mcp']) {
		files.push([join(root, 'scripts', name + '.mjs'), join(runtime, name + '.mjs')])
	}
	await Promise.all([
		...files.map(([from, to]) => copyFile(from, to)),
		cp(join(build, 'client'), join(runtime, 'client'),
			{ recursive: true, filter: name => !basename(name).startsWith('.') }),
		writeFile(join(runtime, 'NODE-LICENSE.txt'), nodeLicense),
	])
	// Tauri may pass verbatim Windows paths. Normalize them before Node resolves its entry module.
	execFileSync(csc, ['/nologo', '/target:winexe', '/platform:x64', '/optimize+',
		'/out:' + join(stage, 'socratica-node.exe'), join(root, 'scripts/windows/NodeLauncher.cs')],
		{ cwd: root, windowsHide: true, stdio: 'inherit' })
	execFileSync(compiler, ['/V2', '/DSTAGE=' + stage, '/DOUTPUT=' + installer,
		...(bootstrapper ? ['/DWEBVIEW2_BOOTSTRAPPER=' + bootstrapper] : []),
		join(root, 'scripts/windows/socratica.nsi')], { cwd: root, stdio: 'inherit', windowsHide: true })

	await mkdir(dirname(output), { recursive: true })
	// Publish a complete installer even when the temporary build is on a different drive.
	const publishing = await mkdtemp(join(dirname(output), '.socratica-publish-'))
	const completed = join(publishing, basename(output))
	try {
		await copyFile(installer, completed)
		await rename(completed, output)
	} finally {
		await rm(completed, { force: true })
		await rmdir(publishing)
	}
	console.log('Windows installer: ' + output)
} finally {
	const actual = await realpath(work)
	if (dirname(actual) === scratchRoot && basename(actual).startsWith('socratica-win-build-')) {
		await rm(actual, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 })
	}
}

