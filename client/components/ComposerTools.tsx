import { Toolbar } from '@base-ui/react/toolbar'
import { ArrowRight01Icon, BookOpen01Icon, Cursor01Icon, GlobalIcon, ScanIcon, Settings02Icon, SlidersHorizontalIcon, VolumeHighIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useRef } from 'react'
import { useValue } from 'tldraw'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { PromptInputButton } from './ai-elements/prompt-input'
import { ComposerChoiceMark, ComposerMenu } from './ComposerMenu'
import { SpokenLanguage } from './VoiceControls'
import { Button } from './ui/button'

export type ToolPickerView = 'tools' | 'spoken-language'

export function ComposerTools({ view, onViewChange, desktop, webSearch, planLesson, onSearch, onPlan,
	onConnections }: {
	view?: ToolPickerView
	onViewChange(view?: ToolPickerView): void
	desktop: boolean
	webSearch: boolean
	planLesson: boolean
	onSearch(): void
	onPlan(): void
	onConnections(): void
}) {
	const agent = useAgent()
	const language = useValue('spoken language name', () => agent.voice.getLanguageName(), [agent])
	const focusAfterAction = useRef<HTMLElement | null>(null)
	const activeModes = [webSearch && 'web search', planLesson && 'lesson planning'].filter(Boolean).join(' and ')
	const toolsLabel = activeModes ? `Composer tools, ${activeModes} on` : 'Composer tools'
	const root = view === 'tools'
	const title = view === 'spoken-language' ? 'Spoken language' : 'Composer tools'

	function pickBoardTool(tool: 'target-shape' | 'target-area') {
		agent.editor.setCurrentTool(tool)
		agent.editor.focus({ focusContainer: false })
		focusAfterAction.current = agent.editor.getContainer()
		onViewChange(undefined)
	}

	return <ComposerMenu open={!!view} onOpenChange={open => onViewChange(open ? 'tools' : undefined)}
		title={title} align="start" backLabel="Back to tools" onBack={view && !root ? () => onViewChange('tools') : undefined}
		finalFocus={() => {
			const target = focusAfterAction.current
			focusAfterAction.current = null
			if (!target) return null
			// The editor container accepts focus but is outside the normal tab order.
			requestAnimationFrame(() => target.focus({ preventScroll: true }))
			return false
		}}
		trigger={<PromptInputButton className="composer-tools-trigger" variant={activeModes ? 'secondary' : 'outline'} size="sm"
			aria-label={toolsLabel} title={toolsLabel}>
			<HugeiconsIcon icon={SlidersHorizontalIcon} aria-hidden="true" /><span>Tools</span>
		</PromptInputButton>}>
		{root && <Toolbar.Root orientation="vertical" aria-label="Composer tools" className="composer-options composer-tools-list">
			<ToolRow icon={Cursor01Icon} label="Attach a shape" onClick={() => pickBoardTool('target-shape')} />
			<ToolRow icon={ScanIcon} label="Attach a board area" onClick={() => pickBoardTool('target-area')} />
			<ToolRow icon={GlobalIcon} label="Search the web" pressed={webSearch} onClick={onSearch} />
			<ToolRow icon={BookOpen01Icon} label="Plan a lesson" pressed={planLesson} onClick={onPlan} />
			<ToolRow icon={VolumeHighIcon} label="Spoken language" value={language} next onClick={() => onViewChange('spoken-language')} />
			{desktop && <ToolRow icon={Settings02Icon} label="Local MCP tools" next onClick={onConnections} />}
		</Toolbar.Root>}
		{view === 'spoken-language' && <SpokenLanguage onSelect={() => onViewChange(undefined)} />}
	</ComposerMenu>
}

function ToolRow({ icon, label, value, next, pressed, onClick }: {
	icon: typeof Cursor01Icon; label: string; value?: string; next?: boolean; pressed?: boolean; onClick(): void
}) {
	return <Toolbar.Button render={<Button type="button" variant="ghost" className="composer-option" />}
		aria-pressed={pressed} onClick={onClick}>
		<HugeiconsIcon icon={icon} strokeWidth={1.8} />
		<span className="composer-option-label">{label}</span>
		{pressed !== undefined && <ComposerChoiceMark />}
		{value && <span className="composer-option-value">{value}</span>}
		{next && <HugeiconsIcon icon={ArrowRight01Icon} />}
	</Toolbar.Button>
}
