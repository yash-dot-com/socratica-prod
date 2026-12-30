import { useEffect, useRef, useState } from 'react'
import { AiChat02Icon, BrowserIcon, Copy01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import promptTemplate from './agent-setup.txt?raw'

const launcherPackage = import.meta.env.VITE_SOCRATICA_PACKAGE
const command = `npx --yes ${launcherPackage}`
const prompt = promptTemplate.trim().replace('{{command}}', command)

export function BrowserLink({ variant = 'primary' }: { variant?: 'primary' | 'secondary' }) {
	return <a href="#browser" className={`action ${variant}`}>
		View browser setup <HugeiconsIcon icon={BrowserIcon} size={17} aria-hidden="true" />
	</a>
}

function CopyButton({ text, label, onFallback }: { text: string; label: string; onFallback(): void }) {
	const [result, setResult] = useState('')
	useEffect(() => {
		if (!result) return
		const timer = setTimeout(() => setResult(''), 2400)
		return () => clearTimeout(timer)
	}, [result])
	async function copy() {
		try {
			await navigator.clipboard.writeText(text)
			setResult('Copied')
		} catch {
			onFallback()
			setResult('Copy manually')
		}
	}
	return <button type="button" className="setup-copy" onClick={copy}>
		<HugeiconsIcon icon={result === 'Copied' ? Tick02Icon : Copy01Icon} size={16} aria-hidden="true" />
		<span aria-live="polite">{result || label}</span>
	</button>
}

export function BrowserSetup() {
	const line = useRef<HTMLElement>(null)
	const preview = useRef<HTMLDetailsElement>(null)
	function select(element: HTMLElement | null) {
		if (!element) return
		element.scrollIntoView({ block: 'nearest' })
		window.getSelection()?.selectAllChildren(element)
	}

	return <section id="browser" className="container browser-setup" aria-labelledby="browser-title">
		<div className="setup-intro">
			<h2 id="browser-title">Set up Socratica in your browser</h2>
			<p>Run the whiteboard locally on macOS, Windows, or Linux.</p>
			<ol>
				<li>Install <a href="https://nodejs.org/en/download" target="_blank" rel="noopener noreferrer">Node.js 22.12 or newer</a> with npm.</li>
				<li>Run the command in Terminal or PowerShell. The first run downloads the runtime, then opens your browser.</li>
				<li>Open <strong>Settings</strong> to connect Codex, Claude Code or Antigravity, or add an API key.</li>
			</ol>
		</div>
		<div className="setup-options">
			<div className="setup-terminal">
				<div className="setup-row">
					<h3>Launch with npm</h3>
					<CopyButton text={command} label="Copy command" onFallback={() => select(line.current)} />
				</div>
				<code ref={line}>{command}</code>
				<p>Keep the terminal open. Press <kbd>Ctrl</kbd> + <kbd>C</kbd> to stop.</p>
				<details><summary>Install in a project</summary><pre>{`npm install ${launcherPackage}\nnpx socratica`}</pre></details>
			</div>
			<div className="setup-agent">
				<div className="setup-row">
					<h3><HugeiconsIcon icon={AiChat02Icon} size={21} aria-hidden="true" />Set up with an agent</h3>
					<CopyButton text={prompt} label="Copy prompt" onFallback={() => {
						if (preview.current) preview.current.open = true
						select(preview.current?.querySelector('pre') ?? null)
					}} />
				</div>
				<p>Paste this prompt into a coding agent on your computer. It can check your setup, start Socratica and verify the local link.</p>
				<details ref={preview}>
					<summary>Read setup prompt</summary>
					<pre>{prompt}</pre>
				</details>
			</div>
		</div>
	</section>
}
