import { SlidersHorizontalIcon, Settings02Icon, ChatGptIcon, ClaudeIcon, GoogleGeminiIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { AGENT_MODEL_DEFINITIONS, getAgentModelDefinition, isLocalTutor, type AgentModelName } from '../../shared/models'
import { PromptInputButton } from './ai-elements/prompt-input'
import { getConnectionStatus, type ConnectionSetup } from './LocalConnections'
import { TextShimmer } from './ui/text-shimmer'
import { Button } from './ui/button'
import { ComposerChoiceMark, ComposerMenu } from './ComposerMenu'

export type ConnectionStatus = Awaited<ReturnType<typeof getConnectionStatus>>

export const tutorNames: Record<AgentModelName, string> = {
	'claude-sonnet-5': 'Claude Sonnet 5',
	'claude-opus-5': 'Claude Opus 5',
	'claude-haiku-4-5': 'Claude Haiku 4.5',
	'gpt-5.6-sol': 'GPT-5.6 Sol',
	'gpt-5.6-terra': 'GPT-5.6 Terra',
	'gpt-5.6-luna': 'GPT-5.6 Luna',
	'gemini-3.8-flash': 'Gemini 3.8 Flash',
	'codex-cli': 'Codex',
	'claude-code-cli': 'Claude Code',
}

function ProviderMark({ provider }: { provider: ReturnType<typeof getAgentModelDefinition>['provider'] }) {
	const claude = provider === 'anthropic' || provider === 'claude-code'
	return <HugeiconsIcon className="provider-mark" data-brand={claude ? 'claude' : provider}
		icon={claude ? ClaudeIcon : provider === 'google' ? GoogleGeminiIcon : ChatGptIcon}
		strokeWidth={1.7} aria-hidden="true" />
}

export function tutorNeedsSetup(model: AgentModelName, status?: ConnectionStatus) {
	if (!status) return false
	const { provider } = getAgentModelDefinition(model)
	if (provider === 'codex') return status.cliConnections?.codex === false || !status.localTutors.codex || !status.localTutors.hasCodex
	if (provider === 'claude-code') return status.cliConnections?.claude === false || !status.localTutors.claude || !status.localTutors.hasClaude || !status.providers.anthropic
	return !status.providers[provider]
}

export function TutorModelPicker({ model, open, desktop, needsSetup, status, pending, failed, onOpenChange, onModelChange, onConnections, onRefresh }: {
	model: AgentModelName; open: boolean; desktop: boolean; needsSetup: boolean
	status?: ConnectionStatus; pending: boolean; failed: boolean
	onOpenChange(open: boolean): void
	onModelChange(model: AgentModelName): void
	onConnections(setup: ConnectionSetup): void
	onRefresh(): void
}) {
	const models = Object.values(AGENT_MODEL_DEFINITIONS)
	function modelList(label: string, local: boolean) {
		return <ul aria-label={label}>
			{models.filter(item => isLocalTutor(item.provider) === local).map(item => {
				const setup = desktop && tutorNeedsSetup(item.name, status)
				const hint = setup ? local ? 'Set up local connection' : 'Add provider API key' : undefined
				return <li key={item.name}>
					<Button type="button" variant="ghost" size="sm" className="composer-option picker-choice"
						aria-pressed={item.name === model && !setup} aria-description={hint}
						onClick={() => {
							if (item.provider === 'codex') onConnections('select-codex')
							else if (item.provider === 'claude-code' && (!status || setup || failed)) onConnections('claude-code')
							else onModelChange(item.name)
						}}>
						<ProviderMark provider={item.provider} /><span className="composer-option-label">{tutorNames[item.name]}</span>
						<ComposerChoiceMark />
					</Button>
				</li>
			})}
		</ul>
	}
	const statusMessage = failed ? <div className="composer-menu-note flex items-center gap-2" role="alert">
		<p className="grow">Couldn’t check local connections.</p>
		<Button type="button" size="sm" variant="outline" onClick={onRefresh}>Retry</Button>
	</div> : pending && !status ? <p className="composer-menu-note" role="status"><TextShimmer>Checking connections…</TextShimmer></p> : null

	const pickerLabel = needsSetup ? 'Set up tutor' : `Choose model, ${tutorNames[model]}`
	return <ComposerMenu open={open} onOpenChange={onOpenChange}
		title="Tutor options" hideTitle align="end"
		trigger={<PromptInputButton variant="ghost" size="icon-sm" className="composer-model" aria-label={pickerLabel} title={pickerLabel}>
			<HugeiconsIcon icon={SlidersHorizontalIcon} strokeWidth={1.8} aria-hidden="true" />
		</PromptInputButton>}>
		<div className="model-picker-groups">
			<section>
				<h3>API models</h3>
				{modelList('API models', false)}
			</section>
			{desktop && <section>
				<h3>Local connections</h3>
				{statusMessage}
				{modelList('Local connections', true)}
				<Button type="button" size="sm" variant="ghost" className="model-settings"
					aria-label="Configure local connections" onClick={() => onConnections('codex')}>
					<HugeiconsIcon icon={Settings02Icon} aria-hidden="true" />Settings
				</Button>
			</section>}
			{!desktop && import.meta.env.DEV && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && <section>
				<h3>Local connections</h3>
				<a className="composer-option picker-choice" href="http://127.0.0.1:17437/" target="_blank" rel="noreferrer">
					Open Codex &amp; Claude Code workspace
				</a>
				<p className="composer-menu-note">Start this workspace with <code>npm run desktop:dev</code>.</p>
			</section>}
		</div>
	</ComposerMenu>
}
