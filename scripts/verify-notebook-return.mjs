// With Socratica's dev server running: node scripts/verify-notebook-return.mjs
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const origin = process.env.SOCRATICA_TEST_ORIGIN || 'http://127.0.0.1:5175'
const chrome = process.env.CHROME_PATH || ({
	win32: join(process.env.ProgramFiles || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe'),
	darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})[process.platform] || 'google-chrome'
const profile = await mkdtemp(join(tmpdir(), 'socratica-notebook-return-'))
const browser = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-extensions',
	'--disable-background-networking', '--no-default-browser-check', '--user-data-dir=' + profile,
	'--remote-debugging-port=0', 'about:blank'], { windowsHide: true, stdio: 'ignore' })
const closed = new Promise(resolve => { browser.once('exit', resolve); browser.once('error', resolve) })
let socket

async function eventually(fn, description, timeout = 30000) {
	const until = Date.now() + timeout
	while (Date.now() < until) {
		try { const result = await fn(); if (result) return result } catch { /* A fresh document may still be loading. */ }
		await delay(75)
	}
	throw new Error('Timed out waiting for ' + description)
}

try {
	const port = await eventually(async () => parseInt(await readFile(join(profile, 'DevToolsActivePort'), 'utf8')), 'Chrome debugger')
	const tabs = await (await fetch('http://127.0.0.1:' + port + '/json')).json()
	socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl)
	await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
	let sequence = 0
	const replies = new Map()
	socket.onmessage = event => {
		const item = JSON.parse(event.data)
		const reply = replies.get(item.id)
		if (!reply) return
		replies.delete(item.id)
		if (item.error) reply.reject(Error(item.error.message))
		else reply.resolve(item.result)
	}
	function send(method, params = {}) {
		const id = ++sequence
		return new Promise((resolve, reject) => {
			replies.set(id, { resolve, reject })
			socket.send(JSON.stringify({ id, method, params }))
		})
	}
	async function evaluate(expression) {
		const reply = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
		if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text)
		return reply.result.value
	}
	const waitFor = (expression, timeout) => eventually(() => evaluate(expression), expression, timeout)
	async function navigate(path) {
		await send('Page.navigate', { url: origin + path })
		await waitFor('location.href === ' + JSON.stringify(origin + path) + ' && document.readyState === "complete"')
	}
	async function click(selector) {
		const coords = await eventually(() => evaluate(`(() => {
			const element = document.querySelector(${JSON.stringify(selector)})
			if (!element) return null
			element.scrollIntoView({ block: 'nearest' })
			const rect = element.getBoundingClientRect()
			const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2
			return element.contains(document.elementFromPoint(x, y)) ? { x, y } : null
		})()`), 'clickable ' + selector)
		for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...coords, button: 'left', clickCount: 1 })
	}
	const menuItem = "[...document.querySelectorAll('[role=menuitem]')].find(item => item.textContent.includes('Back to notebooks'))"
	async function backToNotebooks(beforeClick = '') {
		await click('[data-testid="main-menu.button"]')
		await waitFor('!!' + menuItem)
		// The change and the menu activation occur in the same task, before tldraw's next frame.
		await evaluate(beforeClick + ';' + menuItem + '.click();true')
		await waitFor("!location.search.includes('notebook=') && !!document.querySelector('.nl-screen')", 4000)
	}
	const card = title => '.nl-card-open[aria-label="Open ' + title + '"]'
	const ready = "!!window.agent && !!window.editor && !editor.isDisposed"
	await navigate('/')
	await evaluate(`localStorage.setItem('socratica:notebooks:v1', JSON.stringify({version:1, notebooks:[
		{id:'legacy',title:'Legacy KV',createdAt:1,pinned:false},{id:'normal',title:'Normal notebook',createdAt:2,pinned:false}
	]}))`)

	for (const [id, title, other] of [['legacy', 'Legacy KV', 'Normal notebook'], ['normal', 'Normal notebook', 'Legacy KV']]) {
		const path = '/?workspace=&notebook=' + id
		const shapeId = 'shape:last-edit-' + id
		const prompt = 'How does the KV cache work in ' + id + '?'
		await navigate(path)
		await waitFor(ready)
		await evaluate(`window.originalEditor = editor
			window.originalExport = editor.toImage
			editor.toImage = () => new Promise(() => {})
			editor.createShapes(Array.from({ length: 32 }, (_, i) => ({id:'shape:kv-' + i, type:'geo', x:(i%8)*100, y:Math.floor(i/8)*70, props:{w:80,h:50}})))
			agent.chat.setHistory([{type:'prompt',promptSource:'user',agentFacingMessage:${JSON.stringify(prompt)},userFacingMessage:${JSON.stringify(prompt)},selectedShapes:[],contextItems:[]}])
			agent.teaching.loadLibrary([{id:'kv-lesson',historyStart:0,transcript:[],state:{libraryId:'kv-lesson',plan:{id:'kv-plan',title:'Keys and values',strategy:'draw-then-explain',steps:[{id:'reuse',intent:'Follow cached keys',narration:'Reuse keys and values for earlier tokens.',operations:[]}]},pageId:editor.getCurrentPageId(),offset:{x:0,y:0},stepIndex:0,operationIndex:0,status:'paused',phase:'board',shapeIdMap:{},createdShapeIds:[],equations:{},highlight:null,presentedSteps:[]}}]);true`)
		await backToNotebooks(`editor.createShape({id:${JSON.stringify(shapeId)},type:'geo',props:{w:140,h:80}})`)
		const checkBoard = `!!editor.getShape(${JSON.stringify(shapeId)}) && agent.chat.getHistory().some(p=>p.userFacingMessage===${JSON.stringify(prompt)}) && agent.teaching.getLibrary().some(l=>l.id==='kv-lesson')`
		await click(card(title))
		await waitFor('location.href === ' + JSON.stringify(origin + path) + " && !document.querySelector('.nl-screen')")
		assert.equal(await evaluate('editor === window.originalEditor && ' + checkBoard), true)
		await evaluate('history.forward()')
		await waitFor("!!document.querySelector('.nl-screen')")
		// Refuse writes only to this disposable conversation. Other storage and the board stay live.
		await evaluate(`window.originalSet = Storage.prototype.setItem
			Storage.prototype.setItem = function(key, value) {
				if (key === agentApp.options.persistenceKey + ':state') throw new DOMException('Full', 'QuotaExceededError')
				return window.originalSet.call(this, key, value)
			}`)
		await click(card(other))
		await waitFor("document.querySelector('.notebook-route-save-error')?.textContent.includes('could not be saved')")
		assert.equal(await evaluate(checkBoard), true)
		await click('.notebook-route-save-error button')
		await waitFor("!document.querySelector('.nl-screen')")
		assert.equal(await evaluate('editor === window.originalEditor && ' + checkBoard), true)
		await evaluate('Storage.prototype.setItem = window.originalSet;editor.toImage = window.originalExport')
		await backToNotebooks()
		await click(card(other))
		await waitFor("location.search.includes('notebook=') && !location.search.includes(" + JSON.stringify('notebook=' + id) + ") && " + ready)
		// Open the original notebook from disk. This is a new editor / document.
		await navigate(path)
		await waitFor(ready)
		await waitFor(checkBoard)
		console.log(title + ': hung export, last-tick board edit, saved lesson, conversation, history and refused writes passed.')
	}

	// Rename and delete through the library while its original editor is still mounted.
	async function option(title, label) {
		await click('.nl-more[aria-label="Options for ' + title + '"]')
		const item = `[...document.querySelectorAll('[role=menuitem]')].find(el => el.textContent.trim() === ${JSON.stringify(label)})`
		await waitFor('!!' + item)
		await evaluate(item + '.click();true')
		await waitFor("!!document.querySelector('.nl-form')")
	}
	await backToNotebooks()
	await option('Normal notebook', 'Rename')
	await evaluate("const input = document.querySelector('.nl-form input');input.focus();input.select()")
	await send('Input.insertText', { text: 'Renamed notebook' })
	await click('.nl-form button[type="submit"]')
	await waitFor("!!document.querySelector('.nl-card-open[aria-label=\"Open Renamed notebook\"]')")
	await click(card('Renamed notebook'))
	await waitFor("document.title === 'Renamed notebook · Socratica' && !document.querySelector('.nl-screen')")
	await backToNotebooks()
	await option('Renamed notebook', 'Delete notebook')
	await click('.nl-form button[type="submit"]')
	await waitFor("!document.querySelector('.nl-card-open[aria-label=\"Open Renamed notebook\"]')")
	await evaluate('history.back()')
	await waitFor("!location.search.includes('notebook=') && history.state?.libraryFrom === null && !!document.querySelector('.nl-screen')")
	console.log('Renamed retained notebook title and deleted notebook browser history passed.')
} finally {
	socket?.close()
	browser.kill()
	await closed
	await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
}

