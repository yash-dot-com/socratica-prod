import { execFile } from 'node:child_process'
import { constants } from 'node:fs'
import { access, readdir, realpath, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, delimiter, isAbsolute, join } from 'node:path'
import { promisify } from 'node:util'
import { isObject, readObject, writePrivateObject } from './desktop-settings.mjs'

const exec = promisify(execFile)
const strings = value => Array.isArray(value) && value.every(item => typeof item === 'string')

export async function openBrowser(url) {
	const [command, ...args] = process.platform === 'win32'
		? [join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'rundll32.exe'), 'url.dll,FileProtocolHandler']
		: [process.platform === 'darwin' ? '/usr/bin/open' : 'xdg-open']
	await exec(command, [...args, url], { windowsHide: true, timeout: 10000 })
}

export async function desktopSearchPath(home = homedir(), env = process.env) {
	const paths = (env.PATH ?? '').split(delimiter).filter(isAbsolute)
	paths.push(...['.local/bin', '.cargo/bin', '.bun/bin', '.volta/bin', '.npm-global/bin', '.local/share/mise/shims', '.local/share/pnpm', 'Library/pnpm', '.claude/local', '.asdf/shims', '.yarn/bin'].map(path => join(home, path)))
	for (const folder of ['.local/share/fnm/node-versions', '.nvm/versions/node']) {
		const root = join(home, folder)
		const versions = await readdir(root).catch(() => [])
		for (const version of versions.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))) {
			paths.push(join(root, version, folder.includes('fnm') ? 'installation/bin' : 'bin'))
		}
	}
	return [...new Set([...paths, '/opt/homebrew/bin', '/opt/local/bin', '/usr/local/bin', '/usr/bin', '/bin'])]
}

export async function findExecutable(command, paths) {
	if (typeof command !== 'string' || !command) return null
	const candidates = isAbsolute(command) ? [command] : /^[\w.-]+$/.test(command) ? paths.map(path => join(path, command)) : []
	if (command === 'node') candidates.push(process.execPath)
	if (process.platform === 'win32' && !isAbsolute(command)) {
		return findExecutableIn(candidates.map(path => path + '.exe'))
	}
	return findExecutableIn(candidates)
}

async function findExecutableIn(candidates) {
	for (const candidate of candidates) {
		try {
			await access(candidate, constants.X_OK)
			if ((await stat(candidate)).isFile()) return candidate
		} catch { /* Check the next location. */ }
	}
	return null
}

export function desktopCliEnvironment(paths, env = process.env) {
	const names = ['HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'SystemRoot', 'TEMP', 'TMP', 'USER', 'LOGNAME', 'LANG', 'LC_ALL', 'TMPDIR', 'CODEX_HOME', 'CLAUDE_CONFIG_DIR', 'XDG_CONFIG_HOME']
	return { ...Object.fromEntries(names.flatMap(name => env[name] ? [[name, env[name]]] : [])), PATH: paths.join(delimiter) }
}

export async function normalizeMcpServer(config, paths, env = process.env) {
	if (!isObject(config)) return null
	const args = config.args ?? []
	if (!strings(args) || ![undefined, 'stdio'].includes(config.type) || 'url' in config || config.enabled === false) return null
	const command = await findExecutable(config.command, paths)
	if (!command) return null
	const variables = isObject(config.env) ? Object.entries(config.env).filter(([, value]) => typeof value === 'string') : []
	const inherited = strings(config.env_vars) ? config.env_vars.filter(name => !/API_KEY$|^SOCRATICA_/i.test(name) && typeof env[name] === 'string') : []
	const cwd = typeof config.cwd === 'string' && isAbsolute(config.cwd) ? config.cwd : undefined
	return { command, args, cwd, env: { PATH: paths.join(delimiter), ...Object.fromEntries(inherited.map(name => [name, env[name]])), ...Object.fromEntries(variables) } }
}

export function listCodexMcp(binary, cwd, env, call = exec) {
	// A cold CLI start can take several seconds even with a valid local account.
	return call(binary, ['mcp', 'list', '--json'], { cwd, env, timeout: 12000, maxBuffer: 256 * 1024 })
		.then(({ stdout }) => {
			const servers = JSON.parse(stdout)
			return Array.isArray(servers) ? servers.filter(server => typeof server?.name === 'string') : []
		})
}

export function mcpEntries(settings) {
	if (settings.mcpServers === undefined) return []
	if (!isObject(settings.mcpServers)) throw new Error('Set mcpServers to an object in the MCP configuration file.')
	return Object.entries(settings.mcpServers)
}

function singleServer(input) {
	if (!Object.hasOwn(input, 'config')) return [input.name, input]
	if (typeof input.config !== 'string') throw new Error('Paste a JSON configuration for one MCP server.')
	let config
	try { config = JSON.parse(input.config) } catch { throw new Error('Paste valid JSON for one MCP server.') }
	if (!isObject(config)) throw new Error('Paste a JSON object for one MCP server.')
	if (Object.hasOwn(config, 'command')) return [config.name, config]
	const entries = Object.hasOwn(config, 'mcpServers') && isObject(config.mcpServers) ? Object.entries(config.mcpServers) : Object.entries(config)
	if (entries.length !== 1) throw new Error('Paste a configuration containing exactly one MCP server.')
	return entries[0]
}

export function createMcpServerStore(data, { searchPath = desktopSearchPath } = {}) {
	let pending = Promise.resolve()
	return function addServer(input) {
		const update = pending.then(async () => {
			if (input.trusted !== true) throw new Error('Confirm that you trust this installed MCP server.')
			const [label, config] = singleServer(input)
			const name = typeof label === 'string' ? label.trim() : ''
			if (!name || name.length > 80 || /[\x00-\x1f\x7f]|^(Codex|Claude Code) · /i.test(name)) {
				throw new Error('Enter a short, distinct name for this MCP server.')
			}
			if (!isObject(config) || (config.type !== undefined && config.type !== 'stdio') || 'url' in config || 'transport' in config) {
				throw new Error('Only installed local stdio servers are supported. Remote URLs and OAuth aren’t supported.')
			}
			if (Object.keys(config).some(key => !['trusted', 'name', 'type', 'command', 'args', 'cwd'].includes(key))) {
				throw new Error('Use only a name, command, arguments, and optional working directory. If the server needs credentials, configure it in Claude Code or Codex instead.')
			}
			const args = config.args === undefined ? [] : config.args
			if (!strings(args) || args.length > 64 || args.some(arg => arg.length > 4096 || arg.includes('\0'))) {
				throw new Error('Enter the server arguments as a list of text values.')
			}
			if (typeof config.command !== 'string' || config.command.includes('\0') || !config.command.trim()) {
				throw new Error('Enter the executable name or full path for an installed server.')
			}
			const command = await findExecutable(config.command.trim(), await searchPath())
			if (!command) throw new Error('Executable not found. Install the server first or enter its full path.')
			const names = [basename(command), basename(await realpath(command).catch(() => command))]
			if (names.some(value => /^(?:sh|bash|dash|zsh|fish|[ktc]sh|tcsh|pwsh|busybox|env|eval|exec|osascript|open|xargs|sudo|doas|su|npm|npx|pnpm|yarn|corepack|bunx|uv|uvx|pipx)$/i.test(value))) {
				throw new Error('Use the installed server’s executable, not a shell or a package launcher.')
			}
			if (names.some(value => /^(?:node(?:js)?|python(?:[\d.]+)?|ruby|perl|php|bun|deno)$/i.test(value)) &&
				!(isAbsolute(args[0] ?? '') && (await stat(args[0]).catch(() => null))?.isFile())) {
				throw new Error('For a script runtime, pass the full path to an installed server script as the first argument.')
			}
			const cwd = config.cwd
			if (cwd !== undefined && (typeof cwd !== 'string' || !isAbsolute(cwd) || !(await stat(cwd).catch(() => null))?.isDirectory())) {
				throw new Error('Enter the full path to an existing working directory.')
			}
			let settings, entries
			try {
				settings = await readObject(join(data, 'mcp.json'))
				entries = mcpEntries(settings)
			} catch { throw new Error('Could not read the local MCP configuration. Check that mcp.json contains valid JSON.') }
			if (entries.some(([key]) => key === name)) throw new Error('An MCP server already has that name.')
			try {
				await writePrivateObject(data, 'mcp.json', { ...settings, mcpServers: { ...settings.mcpServers, [name]: { command, args, cwd } } })
			} catch { throw new Error('Could not save the MCP server. Check permissions for the Socratica application data folder.') }
			return name
		})
		pending = update.catch(() => {})
		return update
	}
}

export async function discoverMcpServers(data, { home = homedir(), env = process.env, paths, call = exec, name } = {}) {
	paths ??= await desktopSearchPath(home, env)
	// Re-read the selected server's config for every invocation, without booting
	// the Codex CLI for unrelated tools. A settings refresh still discovers all.
	const includeCodex = name === undefined || name.startsWith('Codex · ')
	const includeClaude = name === undefined || name.startsWith('Claude Code · ')
	const claudeConfig = env.CLAUDE_CONFIG_DIR ? join(env.CLAUDE_CONFIG_DIR, '.claude.json') : join(home, '.claude.json')
	const [local, claude, codexList] = await Promise.all([
		readObject(join(data, 'mcp.json')),
		includeClaude ? readObject(claudeConfig).catch(() => ({})) : {},
		includeCodex ? findExecutable('codex', paths).then(binary =>
			binary ? listCodexMcp(binary, data, desktopCliEnvironment(paths, env), call).catch(() => []) : []) : [],
	])
	const entries = [
		...mcpEntries(local),
		...(isObject(claude.mcpServers) ? Object.entries(claude.mcpServers) : []).map(([name, config]) => [`Claude Code · ${name}`, config]),
		...codexList.filter(server => server.enabled !== false)
			.map(server => [`Codex · ${server.name}`, server.transport]),
	]
	const targets = entries.filter(([key]) => name === undefined || key === name)
	const normalized = await Promise.all(targets.map(async ([key, config]) => [key, await normalizeMcpServer(config, paths, env)]))
	return Object.fromEntries(normalized.filter(([, config]) => config))
}
