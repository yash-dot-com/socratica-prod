import { MotionConfig } from 'motion/react'
import { FeatureSticker } from './FeatureSticker'
import LandingStory, { LandingHeader } from './LandingStory'
import RecordedBoard from './RecordedBoard'
import { Walkthrough } from './Walkthrough'
import { Footer, Testimonials, ToolOrbit, useLandingTheme } from './LandingExtras'
import './landing-details.css'
import './landing-edition.css'

function BoardFeatures() {
	return <section id="features" className="feature-band"><div className="chapter wrap"><p className="eyebrow">Feature</p><h2>More ways to work it out.</h2>
		<div className="feature-grid">
			<article><div className="feature-drawing app-feature-icon" aria-hidden="true"><FeatureSticker kind="microphone"/></div><h3>Talk to your tutor</h3><p>Ask out loud and hear the reply as you work on the board.</p></article>
			<article><div className="feature-drawing app-feature-icon" aria-hidden="true"><FeatureSticker kind="pencil"/></div><h3>Draw in 2D</h3><p>Sketch a diagram, connect shapes, or edit what the tutor draws.</p></article>
			<article><div className="feature-drawing app-feature-icon" aria-hidden="true"><FeatureSticker kind="pyramid"/></div><h3>Explore in 3D</h3><p>Turn a model and look at it from another angle.</p></article>
			<article><div className="feature-drawing app-feature-icon" aria-hidden="true"><FeatureSticker kind="notebook"/></div><h3>Revisit your notebook</h3><p>Pick up where you left off with your drawing and conversation together.</p></article>
		</div>
	</div></section>
}

export default function LandingPage() {
	const {theme,change} = useLandingTheme()
	return <MotionConfig reducedMotion="user"><div className="blue-page" data-theme={theme} id="top">
		<a className="skip" href="#main">Skip to content</a>
		<div className="lp recorded-header"><LandingHeader theme={theme}/></div>
		<main id="main"><div className="lp recorded-hero"><LandingStory/><RecordedBoard/></div>
		<div className="landing-chapters"><Walkthrough/><BoardFeatures/>
		<ToolOrbit/><Testimonials/></div></main><Footer theme={theme} change={change}/>
	</div></MotionConfig>
}
