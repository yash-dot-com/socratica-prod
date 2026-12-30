import { BrowserLink, BrowserSetup } from './BrowserSetup'
import { WhiteboardExamples } from './WhiteboardExamples'
import { ChalkMarks } from './ChalkMarks'
import { DustWord } from './DustWord'
import { useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { HugeiconsIcon } from '@hugeicons/react'
import { Cancel01Icon, Download02Icon } from '@hugeicons/core-free-icons'
import { Capabilities, LessonPreview } from './Capabilities'
import appIcon from './icon.png'
import './landing.css'

const macDownload = 'https://github.com/yash-dot-com/socratica-prod/releases/download/v1.1.0/Socratica_1.1.0_aarch64.dmg'

function Wordmark() {
	return <a className="wordmark" href="/" aria-label="Socratica home">Socratica<span aria-hidden="true">.</span></a>
}

function showInstallGuide() {
	document.querySelector<HTMLDialogElement>('#install-guide')?.showModal()
}

function DownloadLink({ className }: { className?: string }) {
	return (
		<a className={className} href={macDownload} aria-haspopup="dialog" onClick={showInstallGuide}>
			Download for macOS <HugeiconsIcon icon={Download02Icon} size={16} aria-hidden="true" />
		</a>
	)
}

function LaunchActions() {
	return <div className="launch-actions">
		<BrowserLink />
		<DownloadLink className="action secondary" />
	</div>
}

function InstallGuide() {
	const dialog = useRef<HTMLDialogElement>(null)
	return (
		<dialog ref={dialog} id="install-guide" aria-labelledby="install-title"
			onClick={event => {
				if (event.target === event.currentTarget) dialog.current?.close()
			}}>
			<div className="install-content">
				<div className="install-heading">
					<img src={appIcon} width="52" height="52" alt="" />
					<div>
						<h2 id="install-title">Install Socratica</h2>
						<p>For Macs with Apple silicon</p>
					</div>
					<button aria-label="Close installation guide" onClick={() => dialog.current?.close()}>
						<HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden="true" />
					</button>
				</div>
				<ol>
					<li>Open the <strong>.dmg</strong> file in Downloads.</li>
					<li>Drag <strong>Socratica</strong> into <strong>Applications</strong>, then open it from there.</li>
				</ol>
				<div className="install-help">
					<h3>If macOS can’t verify Socratica</h3>
					<p>Apple hasn’t notarized this version. Only continue if you trust the download from <a href="https://github.com/yash-dot-com/socratica-prod/releases/tag/v1.1.0" target="_blank" rel="noopener noreferrer">our GitHub release</a>.</p>
					<p>Go to <strong>System Settings → Privacy &amp; Security</strong>. Under <strong>Security</strong>, find Socratica, click <strong>Open Anyway</strong> and confirm. This option stays available for about an hour after you try to open the app.</p>
					<p>If macOS reports malware or damage, don’t open the app.</p>
				</div>
				<div className="install-actions">
					<a href="https://support.apple.com/en-us/102445" target="_blank" rel="noopener noreferrer">Apple’s safety guide</a>
					<button className="action primary" onClick={() => dialog.current?.close()}>Close guide</button>
				</div>
			</div>
		</dialog>
	)
}

function SectionLinks() {
	return (
		<ul>
			<li><a href="#showcase">Lesson preview</a></li>
			<li><a href="#examples">Examples</a></li>
			<li><a href="#capabilities">Features</a></li>
			<li><a href="#questions">FAQs</a></li>
		</ul>
	)
}

function Navbar() {
	return <div className="container navbar">
		<Wordmark />
		<nav aria-label="Main navigation"><SectionLinks /></nav>
		<a className="header-setup" href="#browser">Browser setup</a>
	</div>
}

function Hero() {
	return (
		<section className="sky-hero" aria-labelledby="landing-title">
			<div className="hero container">
				<div className="hero-copy">
					<ChalkMarks side="plane" />
					<h1 id="landing-title" aria-label="We learn better when we see, draw, visualize, question, and solve.">
						We learn better<br /><DustWord />
					</h1>
					<p>Sketch a problem on a shared whiteboard. Your AI tutor can see your work, draw the next step, and explain why it works.</p>
					<LaunchActions />
					<ChalkMarks side="planet" />
				</div>
				<LessonPreview />
			</div>
		</section>
	)
}

const questions = [
	['What is Socratica?', 'Socratica is an AI that draws, explains, and works through problems with you on a shared whiteboard. Ask a question, sketch an idea, or point to something already on the board.'],
	['How is it different from asking a chatbot?', 'The board is part of the conversation. Socratica can use your visible work and selected shapes as context, then add or change diagrams and equations on that same canvas. You can draw alongside it and ask about a specific part.'],
	['Is it only for maths?', 'Maths is a natural starting point, but you can also explore physics concepts, algorithms, software architecture, and other ideas that benefit from a visual explanation. Start with your own question rather than a fixed set of lessons.'],
	['Can I use my own worksheets?', 'Yes. Attach an image or PDF to your chat, or start with your own sketch. Ask about the problem you want to understand and add follow-up questions as you work.'],
	['Can I change what Socratica draws?', 'Yes. The canvas is editable. You can move, draw, and annotate objects yourself, and use the board-change controls to review or undo the tutor’s changes.'],
	['Where is my work saved?', 'In the browser, chats and boards stay in the same browser profile at the same local address and port. Clearing site data removes them. The Mac app stores its own copy on your Mac. Tutor requests go to your chosen AI provider.'],
	['How does the headless version work?', <>The <a href="#browser" className="install-link">browser command</a> downloads the launcher and its runtime on first use. It starts a server on your computer and opens the local link printed in your terminal. The default address is <code>http://127.0.0.1:17438/</code>. An internet connection is required for cloud tutors.</>],
	['Can I run it without opening a tab?', <>Add <code>--no-open</code> to the command to print the link, or <code>--json</code> for an agent to read it. If the default port is busy, Socratica tries the next free one. Use <code>--port 17439</code> to pick a specific port. Reuse the same port for your saved chats. See the <a className="install-link" href="/llms.txt">agent instructions</a>.</>],
	['How do I install the macOS app?', <>On a Mac with Apple silicon, open the downloaded disk image and drag Socratica into Applications. If macOS can’t verify the app, <button className="install-link" aria-haspopup="dialog" onClick={showInstallGuide}>see the installation guide</button>.</>],
	['Will every explanation be correct?', 'AI can make mistakes in calculations and drawings. Ask to see the reasoning, check the steps, and compare equations with the diagram. Important answers still deserve an independent check.'],
] as const

function FAQ() {
	return (
		<section className="container faq" id="questions" aria-labelledby="faq-title">
			<h2 id="faq-title">Common questions</h2>
			<div>
				{questions.map(([question, answer]) => (
					<details key={question}>
						<summary>{question}</summary>
						<p>{answer}</p>
					</details>
				))}
			</div>
		</section>
	)
}

function LandingPage() {
	return (
		<>
			<a className="skip" href="#landing-main">Skip to content</a>
			<InstallGuide />
			<header id="top"><Navbar /></header>
			<main id="landing-main">
				<Hero />
				<WhiteboardExamples />
				<Capabilities />
				<FAQ />
				<div className="setup-band" id="download"><BrowserSetup /></div>
			</main>
			<footer>
				<div className="container footer-inner">
					<Wordmark />
					<nav aria-label="Footer navigation"><SectionLinks /></nav>
					<p>© {new Date().getFullYear()} Socratica</p>
				</div>
			</footer>
		</>
	)
}

createRoot(document.getElementById('root')!).render(<LandingPage />)
