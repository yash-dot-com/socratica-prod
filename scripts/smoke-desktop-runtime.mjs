import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'

const [resources, node, worker] = process.argv.slice(2)
assert.ok(resources && node && worker, 'Pass the desktop resource directory and both sidecar paths.')
const runtime = join(resources, 'desktop-runtime.mjs')
await Promise.all([runtime, node, worker, join(resources, 'TLDRAW-SDK-LICENSE.txt')].map(file => stat(file)))

const host = '127.0.0.1'
const reserved = createServer().listen(0, host)
await once(reserved, 'listening')
const { port } = reserved.address()
await new Promise((done, fail) => reserved.close(error => error ? fail(error) : done()))
const data = await mkdtemp(join(tmpdir(), 'socratica-smoke-'))
const child = spawn(resolve(node), [resolve(runtime), resolve(worker), String(port)], {
	env: { ...process.env, SOCRATICA_APP_DATA: data },
	stdio: ['pipe', 'pipe', 'inherit'],
	windowsHide: true,
})
const exited = once(child, 'close').catch(() => [-1])
const output = createInterface({ input: child.stdout })
const origin = `http://${host}:${port}`
try {
	const [ready] = await Promise.race([
		once(output, 'line'),
		exited.then(() => []),
		delay(15_000, [], { ref: false }),
	])
	assert.equal(ready, 'ready', 'The packaged desktop runtime should start.')
	const page = await fetch(origin, { signal: AbortSignal.timeout(5000) })
	assert.ok(page.ok)
	assert.match(await page.text(), /<title>Socratica<\/title>/)
	const config = await fetch(origin + '/api/voice/config', { signal: AbortSignal.timeout(5000) })
	assert.ok([200, 503].includes(config.status), 'The local Worker should respond, even without speech credentials.')
	assert.match(config.headers.get('content-type') ?? '', /application\/json/)
	console.log('The packaged runtime served the workspace and reached its bundled Worker.')
} finally {
	output.close()
	child.stdin.end()
	const result = await Promise.race([exited, delay(3000, null, { ref: false })])
	if (result === null) { child.kill(); await exited }
	await rm(data, { recursive: true, force: true })
}
