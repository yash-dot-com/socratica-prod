import { execFile } from 'node:child_process'
import { constants } from 'node:fs'
import { access, readdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'
import { promisify } from 'node:util'
import { isObject, readObject } from './desktop-settings.mjs'

const exec = promisify(execFile)
const strings = value => Array.isArray(value) && value.every(item => typeof item === 'string')

export async function desktopSearchPath(home = homedir(), env = process.env) {
	const paths = (env.PATH ?? '').split(delimiter).filter(isAbsolute)
	paths.push(...['.local/bin', '.cargo/bin', '.bun/bin', '.volta/bin', '.npm-global/bin', '.local/share/mise/shims', '.local/share/pnpm'].map(path => join(home, path)))
	for (const folder of ['.local/share/fnm/node-versions', '.nvm/versions/node']) {
		const root = join(home, folder)
		const versions = await readdir(root).catch(() => [])
		for (const version of versions.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))) {
			paths.push(join(root, version, folder.includes('fnm') ? 'installation/bin' : 'bin'))
		}
	}
	return [...new Set([...paths, '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin'])]
}

export async function findExecutable(command, paths) {
	if (typeof command !== 'string' || !command) return null
	const candidates = isAbsolute(command) ? [command] : /^[\w.-]+$/.test(command) ? paths.map(path => join(path, command)) : []
	if (command === 'node') candidates.push(process.execPath)
	for (const candidate of candidates) {
		try { await access(candidate, constants.X_OK); return candidate } catch { /* Check the next location. */ }
	}
	return null
}

export function desktopCliEnvironment(paths, env = process.env) {
	const names = ['HOME', 'USER', 'LOGNAME', 'LANG', 'LC_ALL', 'TMPDIR', 'CODEX_HOME', 'CLAUDE_CONFIG_DIR', 'XDG_CONFIG_HOME']
	return { ...Object.fromEntries(names.flatMap(name => env[name] ? [[name, env[name]]] : [])), PATH: paths.join(delimiter) }
}

export async function normalizeMcpServer(config, paths, env = process.env) {
	if (!isObject(config)) return null
	const args = config.args ?? []
	if (!strings(args) || ![undefined, 'stdio'].includes(config.type)) return null
	const command = await findExecutable(config.command, paths)
	if (!command) return null
	const variables = isObject(config.env) ? Object.entries(config.env).filter(([, value]) => typeof value === 'string') : []
	const inherited = strings(config.env_vars) ? config.env_vars.filter(name => !/API_KEY$|^SOCRATICA_/i.test(name) && typeof env[name] === 'string') : []
	const cwd = typeof config.cwd === 'string' && isAbsolute(config.cwd) ? config.cwd : undefined
	return { command, args, cwd, env: { PATH: paths.join(delimiter), ...Object.fromEntries(inherited.map(name => [name, env[name]])), ...Object.fromEntries(variables) } }
}

export function listCodexMcp(binary, cwd, env, call = exec) {
	return call(binary, ['mcp', 'list', '--json'], { cwd, env, timeout: 4000, maxBuffer: 256 * 1024 })
		.then(({ stdout }) => {
			const servers = JSON.parse(stdout)
			return Array.isArray(servers) ? servers.filter(server => typeof server?.name === 'string') : []
		})
}

export async function discoverMcpServers(data, { home = homedir(), env = process.env, paths, call = exec } = {}) {
	paths ??= await desktopSearchPath(home, env)
	const codex = await findExecutable('codex', paths)
	const claudeConfig = env.CLAUDE_CONFIG_DIR ? join(env.CLAUDE_CONFIG_DIR, '.claude.json') : join(home, '.claude.json')
	const [local, claude, codexList] = await Promise.all([
		readObject(join(data, 'mcp.json')).catch(() => ({})),
		readObject(claudeConfig).catch(() => ({})),
		codex ? listCodexMcp(codex, data, desktopCliEnvironment(paths, env), call).catch(() => []) : [],
	])
	const configured = settings => isObject(settings?.mcpServers) ? Object.entries(settings.mcpServers) : []
	const entries = [
		...configured(local),
		...configured(claude).map(([name, config]) => [`Claude Code · ${name}`, config]),
		...codexList.filter(server => server.enabled !== false)
			.map(server => [`Codex · ${server.name}`, server.transport]),
	]
	const normalized = await Promise.all(entries.map(async ([name, config]) => [name, await normalizeMcpServer(config, paths, env)]))
	return Object.fromEntries(normalized.filter(([, config]) => config))
}
