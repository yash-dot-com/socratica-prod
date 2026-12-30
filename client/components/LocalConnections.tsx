import { Switch } from '@base-ui/react/switch'
import { LANGUAGES, useValue } from 'tldraw'
import { APPROACHES, DEFAULT_STUDY_PREFERENCES, DIAGRAM_STYLES, LEVELS, type StudyPreferences } from '../../shared/types/StudyPreferences'
import { VOICE_LANGUAGES, type VoiceLanguage } from '../../shared/types/Voice'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { readAppearance, saveAppearance } from '../appearance'
import { readStudyPreferences, saveStudyPreferences } from '../notebooks/studyPreferences'
import { NativeSelect, NativeSelectOption } from './ui/native-select'
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { getAgentModelDefinition, isLocalTutor, type AgentModelName } from '../../shared/models'
import { Button } from './ui/button'
import { ConfirmAction } from './ui/confirm-action'
import { Dialog, DialogContent, DialogTitle } from './ui/dialog'
import { Input } from './ui/input'
import { ArrowDown01Icon, InformationCircleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from './ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { Skeleton } from './ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs'
import { Textarea } from './ui/textarea'
import { ComposerChoiceMark } from './ComposerMenu'

interface Connections {
	servers: string[]
	serverError?: string
	providers: Record<string, boolean>
	speech: Record<string, boolean>
	missingSpeech?: ('sarvam' | 'gnani')[]
	canSaveKeys: boolean
	canAddServers: boolean
	cliConnections?: Partial<Record<'codex' | 'claude' | 'antigravity', boolean>> & { codexModel?: string | null }
	localTutors: { codex: boolean; claude: boolean; hasCodex: boolean; hasClaude: boolean; antigravity?: boolean; hasAntigravity?: boolean }
}

const providers = {
	openai: { label: 'OpenAI', variable: 'OPENAI_API_KEY', url: 'https://platform.openai.com/api-keys' },
	anthropic: { label: 'Anthropic', variable: 'ANTHROPIC_API_KEY', url: 'https://console.anthropic.com/settings/keys' },
	google: { label: 'Google', variable: 'GOOGLE_API_KEY', url: 'https://aistudio.google.com/app/apikey' },
	sarvam: { label: 'Sarvam', variable: 'SARVAM_API_KEY', url: 'https://dashboard.sarvam.ai/' },
	gnani: { label: 'Gnani', variable: 'GNANI_API_KEY' },
}
type Provider = keyof typeof providers
export type ConnectionSetup = TutorConnectionView | 'select-codex' | 'sarvam' | 'gnani' | 'mcp'
export type TutorConnectionView = 'codex' | 'claude-code' | 'antigravity' | 'tutor-api'
export const tutorModels = { openai: 'gpt-5.6-sol', anthropic: 'claude-sonnet-5', google: 'gemini-3.8-flash' } satisfies Record<string, AgentModelName>
const preferences = { general: 'General', board: 'Whiteboard' } as const
const areas = { ...preferences, codex: 'Codex CLI', 'claude-code': 'Claude Code', antigravity: 'Antigravity', 'tutor-api': 'API keys', voice: 'Voice', mcp: 'MCP tools' } as const
type Area = keyof typeof areas
const categories = Object.keys(import.meta.env.MODE === 'desktop' ? areas : preferences) as Area[]
type LocalTool = { name: string; description?: string; inputSchema?: { properties?: Record<string, unknown>; required?: string[] } }

const note = 'text-sm leading-5 text-muted-foreground'
const inlineLink = 'font-medium text-foreground underline underline-offset-3'
const actions = 'flex flex-wrap items-center gap-2'
const label = 'grid min-w-0 gap-2 text-sm'

async function callLocal<T>(path: string, body: object | undefined, signal: AbortSignal): Promise<T> {
	const response = await fetch('/api/local-connections/' + path, {
		method: body ? 'POST' : 'GET',
		headers: { 'x-socratica-local': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) },
		body: body && JSON.stringify(body),
		signal,
	})
	const fallback = 'The local runtime could not complete this request. Try again from Socratica.'
	const data = await response.json().catch(() => { throw new Error(fallback) }) as T & { error?: string }
	if (!response.ok) throw new Error(data?.error || fallback)
	return data
}

export const getCodexAccount = (signal: AbortSignal) => callLocal<{ signedIn: boolean }>('codex', undefined, signal)
export const getConnectionStatus = (signal: AbortSignal, quick = false) => callLocal<Connections>(quick ? 'status?quick=1' : 'status', undefined, signal)

function message(cause: unknown, fallback: string) {
	return cause instanceof Error ? cause.message : fallback
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
	return <a className={inlineLink} href={href} target="_blank" rel="noreferrer">{children}</a>
}

function ConnectionHelp({ title, children }: { title: string; children: ReactNode }) {
	return <Popover>
		<PopoverTrigger aria-label={`Help with ${title}`} render={<Button type="button" variant="ghost" size="icon-sm" />}>
			<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
		</PopoverTrigger>
		<PopoverContent aria-label={`${title} help`} className="app-ui w-64 max-w-[var(--available-width)] p-4">
			{children}
		</PopoverContent>
	</Popover>
}

function ConnectionChoice<T extends string>({ title, help, value, options, optionLabel, disabled, onChange }: {
	title: string; help?: ReactNode; value: T; options: readonly T[]; optionLabel?(value: T): string; disabled: boolean; onChange(value: T): void
}) {
	const id = useId()
	return <div className={label}>
		<div className="flex items-center gap-1">
			<span id={id}>{title}</span>
			{help && <ConnectionHelp title={title}>{help}</ConnectionHelp>}
		</div>
		<DropdownMenu modal={false}>
			<DropdownMenuTrigger disabled={disabled} aria-labelledby={id + ' ' + id + '-value'}
				render={<Button type="button" variant="outline" className="w-full justify-between" />}>
				<span id={id + '-value'} className="truncate">{optionLabel?.(value) ?? value}</span>
				<HugeiconsIcon icon={ArrowDown01Icon} />
			</DropdownMenuTrigger>
			<DropdownMenuContent className="app-ui connection-choice-menu" aria-label={title}>
				<DropdownMenuRadioGroup value={value} onValueChange={onChange}>
					{options.map(option => <DropdownMenuRadioItem key={option} value={option} closeOnClick>
						<span className="composer-option-label">{optionLabel?.(option) ?? option}</span>
						<ComposerChoiceMark />
					</DropdownMenuRadioItem>)}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	</div>
}

function ConnectionSection({ title, help, children }: { title: string; help?: ReactNode; children: ReactNode }) {
	return <section className="connection-stack">
		<div className="flex items-center gap-1">
			<h3 className="text-sm font-semibold">{title}</h3>
			{help && <ConnectionHelp title={title}>{help}</ConnectionHelp>}
		</div>
		{children}
	</section>
}

function GeneralSettings() {
	const agent = useAgent()
	const [appearance, setAppearance] = useState(readAppearance)
	const [study, setStudy] = useState(() => readStudyPreferences() ?? DEFAULT_STUDY_PREFERENCES)
	const [error, setError] = useState('')
	const language = useValue('spoken language', () => agent.voice.getState().language, [agent])
	const talking = useValue('in voice session', () => agent.voice.getState().active, [agent])

	function save(change: () => void) {
		try {
			change()
			setError('')
		} catch {
			setError('Couldn’t save this setting. Check your browser storage and try again.')
		}
	}

	function studyChoice<K extends keyof StudyPreferences>(key: K, title: string,
		options: readonly { id: StudyPreferences[K]; label: string }[]) {
		return <ConnectionChoice title={title} value={study[key]} disabled={false}
			options={options.map(option => option.id)} optionLabel={id => options.find(option => option.id === id)?.label ?? id}
			onChange={id => save(() => {
				const next = { ...study, [key]: id }
				saveStudyPreferences(next)
				setStudy(next)
			})} />
	}

	return <>
		<ConnectionChoice title="Appearance" value={appearance} options={['dark', 'light'] as const}
			optionLabel={mode => mode === 'dark' ? 'Dark' : 'Light'} disabled={false}
			onChange={mode => save(() => { saveAppearance(mode); setAppearance(mode) })} />
		<ConnectionSection title="Learning preferences">
			{studyChoice('level', 'Learning level', LEVELS)}
			{studyChoice('approach', 'Explanation style', [{ id: 'flexible', label: 'Adapt to the question' }, ...APPROACHES])}
			{studyChoice('diagrams', 'Diagram style', DIAGRAM_STYLES)}
		</ConnectionSection>
		<ConnectionChoice title="Spoken language" value={language} disabled={talking}
			options={Object.keys(VOICE_LANGUAGES) as VoiceLanguage[]} optionLabel={code => VOICE_LANGUAGES[code]}
			onChange={code => agent.voice.setLanguage(code)} />
		{talking && <p className={note}>End the voice session to change its language.</p>}
		{error && <p role="alert" className="text-destructive">{error}</p>}
	</>
}

function BoardToggle({ title, checked, onChange }: {
	title: string; checked: boolean; onChange(value: boolean): void
}) {
	return <label className="board-toggle">
		{title}
		<Switch.Root checked={checked} onCheckedChange={onChange} aria-label={title}><Switch.Thumb /></Switch.Root>
	</label>
}

function BoardSettings() {
	const { editor } = useAgent()
	const { user } = editor
	const board = useValue('board preferences', () => editor.getInstanceState(), [editor])
	const prefs = useValue('drawing preferences', () => user.getUserPreferences(), [user])
	const paste = useValue('paste at cursor', () => user.getIsPasteAtCursorMode(), [user])
	const edge = useValue('edge scrolling', () => user.getEdgeScrollSpeed() > 0, [user])
	return <>
		<ConnectionSection title="Drawing">
			<BoardToggle title="Show grid" checked={board.isGridMode} onChange={isGridMode => editor.updateInstanceState({ isGridMode })} />
			<BoardToggle title="Snap to shapes" checked={prefs.isSnapMode} onChange={isSnapMode => user.updateUserPreferences({ isSnapMode })} />
			<BoardToggle title="Keep tool selected" checked={board.isToolLocked} onChange={isToolLocked => editor.updateInstanceState({ isToolLocked })} />
			<BoardToggle title="Select on wrap" checked={prefs.isWrapMode} onChange={isWrapMode => user.updateUserPreferences({ isWrapMode })} />
			<BoardToggle title="Dynamic size" checked={prefs.isDynamicResizeMode} onChange={isDynamicSizeMode => user.updateUserPreferences({ isDynamicSizeMode })} />
			<BoardToggle title="Paste at cursor" checked={paste} onChange={isPasteAtCursorMode => user.updateUserPreferences({ isPasteAtCursorMode })} />
		</ConnectionSection>
		<ConnectionSection title="Navigation">
			<ConnectionChoice title="Input device" value={prefs.inputMode ?? 'auto'} options={['auto', 'mouse', 'trackpad'] as const}
				optionLabel={mode => ({ auto: 'Automatic', trackpad: 'Trackpad', mouse: 'Mouse' })[mode]}
				disabled={false} onChange={mode => user.updateUserPreferences({ inputMode: mode === 'auto' ? null : mode })} />
			<BoardToggle title="Scroll at edges" checked={edge} onChange={enabled => user.updateUserPreferences({ edgeScrollSpeed: enabled ? 1 : 0 })} />
			<BoardToggle title="Invert zoom" checked={prefs.isZoomDirectionInverted} onChange={isZoomDirectionInverted => user.updateUserPreferences({ isZoomDirectionInverted })} />
			<BoardToggle title="Focus mode" checked={board.isFocusMode} onChange={isFocusMode => editor.updateInstanceState({ isFocusMode })} />
		</ConnectionSection>
		<ConnectionSection title="Accessibility">
			<ConnectionChoice title="Whiteboard language" value={prefs.locale} options={LANGUAGES.map(item => item.locale)}
				optionLabel={locale => LANGUAGES.find(item => item.locale === locale)?.label ?? locale}
				disabled={false} onChange={locale => user.updateUserPreferences({ locale })} />
			<BoardToggle title="Reduce motion" checked={prefs.animationSpeed === 0} onChange={reduce => user.updateUserPreferences({ animationSpeed: reduce ? 0 : 1 })} />
			<BoardToggle title="Keyboard shortcuts" checked={prefs.areKeyboardShortcutsEnabled} onChange={areKeyboardShortcutsEnabled => user.updateUserPreferences({ areKeyboardShortcutsEnabled })} />
			<BoardToggle title="Enhanced accessibility" checked={prefs.enhancedA11yMode} onChange={enhancedA11yMode => user.updateUserPreferences({ enhancedA11yMode })} />
		</ConnectionSection>
		<BoardToggle title="Debug mode" checked={board.isDebugMode} onChange={isDebugMode => editor.updateInstanceState({ isDebugMode })} />
	</>
}

export interface LocalToolResult { label: string; text: string }

type ConnectionProps = {
	onUseResult(result: LocalToolResult): void
	onStatusChange?(status: Connections): void
	setup: ConnectionSetup | 'general'
	model: AgentModelName
	onUseModel(model: AgentModelName): void
	onClose(): void
	returnFocus?: React.RefObject<HTMLTextAreaElement | null>
}

export function LocalConnections({ onUseResult, onStatusChange, setup, model, onUseModel, onClose, returnFocus }: ConnectionProps) {
	const [area, setArea] = useState<Area>(setup === 'select-codex' ? 'codex' : setup === 'sarvam' || setup === 'gnani' ? 'voice' : setup)
	const scanServers = area === 'mcp'
	const local = area !== 'general' && area !== 'board'
	const [settings, setSettings] = useState<Connections>()
	const [error, setError] = useState('')
	const [checking, setChecking] = useState(true)
	const pending = useRef<AbortController | null>(null)
	const statusCallback = useRef(onStatusChange)
	statusCallback.current = onStatusChange

	const updateStatus = useCallback((next: Connections) => {
		setSettings(next)
		statusCallback.current?.(next)
	}, [])

	const refresh = useCallback(async () => {
		pending.current?.abort()
		const controller = new AbortController()
		pending.current = controller
		setChecking(true)
		setError('')
		try {
			const next = await getConnectionStatus(controller.signal, !scanServers)
			if (!controller.signal.aborted) updateStatus(next)
		} catch (cause) {
			if (!controller.signal.aborted) setError(message(cause, 'Could not check connections.'))
		} finally {
			if (!controller.signal.aborted) setChecking(false)
		}
	}, [scanServers, updateStatus])

	useEffect(() => {
		if (local) void refresh()
		return () => pending.current?.abort()
	}, [local, refresh])

	const serversSaved = (name: string) => {
		setSettings(previous => previous && ({ ...previous, servers: [...new Set([...previous.servers, name])] }))
	}
	const settingsTools = { checking, refresh: () => void refresh() }

	return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
		<DialogContent className="app-ui connections-dialog" finalFocus={returnFocus}>
			<div className="settings-heading">
				<DialogTitle>Settings</DialogTitle>
				<NativeSelect aria-label="Settings category" value={area} onChange={event => setArea(event.target.value as Area)}>
					{categories.map(id => <NativeSelectOption key={id} value={id}>{areas[id]}</NativeSelectOption>)}
				</NativeSelect>
			</div>
			<Tabs orientation="vertical" value={area} onValueChange={(value) => setArea(value as Area)}>
				<TabsList aria-label="Settings categories">
					{categories.map(id => <TabsTrigger key={id} value={id}>{areas[id]}</TabsTrigger>)}
				</TabsList>
				<div className="connection-settings-pane" key={area}>
					{area === 'general' && <TabsContent value="general"><GeneralSettings /></TabsContent>}
					{area === 'board' && <TabsContent value="board"><BoardSettings /></TabsContent>}
					{local && checking && !settings && <p className={note} role="status">Checking local connections…</p>}
					{local && error && <div className={actions}>
						<p className="text-sm text-destructive" role="alert">{error}</p>
						<Button type="button" size="sm" variant="outline" onClick={() => void refresh()}>Try again</Button>
					</div>}
					{local && settings && <>
						{area !== 'voice' && area !== 'mcp' && <TabsContent key={area} value={area}>
							<TutorConnection settings={settings} model={model} view={area} onUseModel={onUseModel}
								onChange={updateStatus} checking={checking} refresh={settingsTools.refresh} choosingCodex={setup === 'select-codex'} />
						</TabsContent>}
						<TabsContent value="voice">
							<ConnectionSection title="Voice providers">
								<p className={note}>{settings.missingSpeech?.length ? `Missing voice API ${settings.missingSpeech.length === 1 ? 'key' : 'keys'}: ${settings.missingSpeech.map(id => providers[id].label).join(' and ')}.` : 'No configured voice provider is missing a key.'}</p>
								<VoiceConnection settings={settings} onChange={updateStatus}
									provider={setup === 'sarvam' || setup === 'gnani' ? setup : undefined} />
							</ConnectionSection>
						</TabsContent>
						<TabsContent value="mcp">
							<McpConnection settings={settings} onUseResult={onUseResult} onAdd={serversSaved} {...settingsTools} />
						</TabsContent>
					</>}
				</div>
			</Tabs>
		</DialogContent>
	</Dialog>
}

export function VoiceConnection({ settings, onChange, provider }: {
	settings: Connections; onChange(status: Connections): void; provider?: 'sarvam' | 'gnani'
}) {
	return <ProviderKeyForm choices={['sarvam', 'gnani']} provider={provider ?? settings.missingSpeech?.[0] ?? 'sarvam'}
		settings={settings} onChange={onChange} />
}

export function TutorConnectionLoading({ message }: { message: string }) {
	return <div className="connection-stack" role="status">
		<p className={note}>{message}</p>
		<div className="connection-stack" aria-hidden="true">
			<Skeleton className="h-2.5 w-48 max-w-full bg-border motion-reduce:animate-none" />
			<Skeleton className="h-6 w-24 rounded-full bg-border motion-reduce:animate-none" />
		</div>
	</div>
}

export function TutorConnection({ settings, model, view, onUseModel, onChange, checking, refresh, choosingCodex = false, enableApiSelection }: {
	settings: Connections; model: AgentModelName; view: TutorConnectionView; onUseModel(model: AgentModelName): void
	onChange(status: Connections): void; checking: boolean; refresh(): void; choosingCodex?: boolean; enableApiSelection?: boolean
}) {
	const cli = view === 'antigravity' ? 'antigravity' : view === 'codex' ? 'codex' : 'claude'
	const cliModel = cli === 'antigravity' ? 'antigravity-cli' : cli === 'codex' ? 'codex-cli' : 'claude-code-cli'
	const saved = settings.cliConnections?.[cli]
	const connected = cli === 'antigravity' ? saved === true : saved !== false
	const [changing, setChanging] = useState(false)
	const [error, setError] = useState('')
	async function saveConnection(path: 'cli' | 'codex/models', body: object, select: boolean) {
		setChanging(true)
		setError('')
		try {
			const cliConnections = await callLocal<NonNullable<Connections['cliConnections']>>(path, body, AbortSignal.timeout(15000))
			onChange({ ...settings, cliConnections })
			if (select) onUseModel(cliModel)
		} catch (cause) {
			setError(message(cause, 'Could not update the CLI connection. Try again.'))
		} finally { setChanging(false) }
	}
	const connectionAction = <>
		{connected && <p className={note} role="status">Connected to Socratica</p>}
		<div className={actions}>
			{connected && (model !== cliModel || (choosingCodex && cli === 'codex')) && <Button type="button" size="sm" variant="secondary" disabled={changing}
				onClick={() => onUseModel(cliModel)}>Use for tutoring</Button>}
			<Button type="button" size="sm" variant={connected ? 'outline' : 'default'} disabled={changing}
				onClick={() => void saveConnection('cli', { provider: cli, connected: !connected }, !connected && cli !== 'codex')}>{connected ? 'Disconnect' : 'Connect'}</Button>
		</div>
		{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
	</>
	const local = settings.localTutors
	const selectedProvider = getAgentModelDefinition(model).provider
	const apiProvider = isLocalTutor(selectedProvider) ? selectedProvider === 'claude-code' ? 'anthropic' : selectedProvider === 'antigravity' ? 'google' : 'openai' : selectedProvider
	const checkInstall = <Button type="button" size="sm" variant="outline" disabled={checking} onClick={refresh}>
		{checking ? 'Checking…' : 'Check installation'}
	</Button>

	if (view === 'tutor-api') return <ProviderKeyForm provider={apiProvider} choices={['openai', 'anthropic', 'google']}
		onUseProvider={enableApiSelection ? id => onUseModel(tutorModels[id]) : undefined}
		activeProvider={selectedProvider}
		settings={settings} onChange={onChange} />

	if (view === 'antigravity') return <div className="connection-stack">
		{!local.antigravity ? <p className={note}>Start Socratica locally to connect Antigravity.</p>
			: !local.hasAntigravity ? <><p className={note}><ExternalLink href="https://antigravity.google/docs/cli/">Install Antigravity CLI</ExternalLink> and run <code>agy</code> to sign in.</p>{checkInstall}</>
			: <><p className={note}>Sign in with <code>agy</code> in your terminal first. Antigravity uses its default model and receives your question and board context. Web search is unavailable.</p>{connectionAction}</>}
	</div>

	if (view === 'codex') return <div className="connection-stack">
		{!local.codex ? <p className={note}>Start Socratica locally to connect the Codex CLI.</p>
			: !local.hasCodex ? <><p className={note}><ExternalLink href="https://developers.openai.com/codex/cli">Install the Codex CLI</ExternalLink> on this computer.</p>{checkInstall}</>
			: !connected ? connectionAction
			: <CodexConnection>
				<CodexModelChoice value={settings.cliConnections?.codexModel ?? ''} disabled={changing}
					onChange={value => void saveConnection('codex/models', { model: value || null }, choosingCodex)} />
				{connectionAction}
			</CodexConnection>}
	</div>

	return <div className="connection-stack">
		{!local.claude ? <p className={note}>Start Socratica locally to connect the Claude Code CLI.</p>
			: !local.hasClaude ? <><p className={note}><ExternalLink href="https://code.claude.com/docs/en/setup">Install Claude Code</ExternalLink> on this computer.</p>{checkInstall}</>
			: !settings.providers.anthropic ? <ProviderKeyForm provider="anthropic" settings={settings} onChange={onChange} />
			: connectionAction}
	</div>
}

function CodexModelChoice({ value, disabled, onChange }: { value: string; disabled: boolean; onChange(value: string): void }) {
	const [models, setModels] = useState<{ id: string; label: string }[]>()
	const [attempt, setAttempt] = useState(0)
	useEffect(() => {
		const controller = new AbortController()
		setModels(undefined)
		void callLocal<{ id: string; label: string }[]>('codex/models', undefined, controller.signal)
			.then(setModels, () => { if (!controller.signal.aborted) setModels([]) })
		return () => controller.abort()
	}, [attempt])
	if (!models) return <TutorConnectionLoading message="Loading Codex models…" />
	return <>
		<ConnectionChoice title="Codex model" value={value} options={['', ...models.map(item => item.id)]}
			optionLabel={id => id ? models.find(item => item.id === id)?.label ?? id : 'Codex default'}
			disabled={disabled || (!models.length && !value)} onChange={onChange} />
		{!models.length && <div className={actions}>
			<p className={note} role="alert">Couldn’t load Codex models.</p>
			<Button type="button" variant="outline" size="sm" onClick={() => setAttempt(attempt + 1)}>Retry</Button>
		</div>}
	</>
}

function CodexConnection({ children }: { children: ReactNode }) {
	const [signedIn, setSignedIn] = useState<boolean>()
	const [failure, setFailure] = useState<{ action: 'opening' | 'checking'; detail: string }>()
	const [busy, setBusy] = useState<'checking' | 'opening' | null>('checking')
	const [opened, setOpened] = useState(false)
	const pending = useRef<AbortController | null>(null)

	const action = useCallback(async (mode: 'checking' | 'opening') => {
		pending.current?.abort()
		const controller = new AbortController()
		pending.current = controller
		setBusy(mode)
		setFailure(undefined)
		try {
			if (mode === 'checking') {
				const result = await getCodexAccount(controller.signal)
				if (controller.signal.aborted) return
				setSignedIn(result.signedIn)
			} else {
				await callLocal('codex/sign-in', {}, controller.signal)
				setOpened(true)
			}
		} catch (cause) {
			if (!controller.signal.aborted) {
				if (mode === 'checking') setSignedIn(undefined)
				setFailure({ action: mode, detail: message(cause, 'Could not connect to Codex.') })
			}
		} finally {
			if (!controller.signal.aborted) setBusy(null)
		}
	}, [])
	useEffect(() => {
		void action('checking')
		return () => pending.current?.abort()
	}, [action])

	if (busy === 'checking') return <TutorConnectionLoading message="Checking Codex sign-in…" />
	if (signedIn && !busy) return children

	if (failure) return <div className={actions}>
		<p className="text-sm" role="alert">{failure.action === 'checking' ? 'Couldn’t check Codex sign-in.' : 'Couldn’t open browser sign-in.'}</p>
		<Popover>
			<PopoverTrigger aria-label="Codex sign-in help" render={<Button type="button" variant="ghost" size="icon-sm" />}>
				<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
			</PopoverTrigger>
			<PopoverContent aria-label="Codex sign-in help" align="start" className="app-ui max-w-[var(--available-width)]">
				<p>{failure.detail}</p>
				<p className={note}>To sign in from Terminal, run <code>codex login</code>.</p>
				{failure.action === 'opening' && <Button type="button" size="sm" variant="outline" onClick={() => void action('checking')}>Check sign-in</Button>}
			</PopoverContent>
		</Popover>
		<Button type="button" size="sm" variant="outline" onClick={() => void action(failure.action)}>Retry</Button>
	</div>

	return <>
		<p className={note} role="status">{busy === 'opening' ? 'Opening sign-in in your browser…'
			: opened ? 'Finish signing in in your browser, then check sign-in here.'
			: 'Connect your ChatGPT account to use Codex.'}</p>
		{!busy && <div className={actions}>
			{signedIn === false && <Button type="button" size="sm" disabled={!!busy} onClick={() => void action('opening')}>{opened ? 'Reopen browser sign-in' : 'Sign in with ChatGPT'}</Button>}
			<Button type="button" size="sm" variant="outline" disabled={!!busy} onClick={() => void action('checking')}>Check sign-in</Button>
		</div>}
	</>
}

export function DevelopmentApiSetup({ voice = false }: { voice?: boolean }) {
	const choices: Provider[] = voice ? ['sarvam', 'gnani'] : ['openai', 'anthropic', 'google']
	const [provider, setProvider] = useState<Provider>(choices[0])
	const info = providers[provider]
	return <div className="connection-stack">
		<ConnectionChoice<Provider> title={voice ? 'Voice provider' : 'API provider'} value={provider} options={choices} disabled={false}
			optionLabel={id => providers[id].label} onChange={setProvider} />
		<p className={note}>Set <code>{info.variable}</code> in <code>.dev.vars</code> and restart the development server.</p>
		{'url' in info && <ExternalLink href={info.url}>Get {provider === 'anthropic' || provider === 'openai' ? 'an' : 'a'} {info.label} API key</ExternalLink>}
	</div>
}

function ProviderKeyForm({ settings, onChange, provider: initialProvider, choices, activeProvider, onUseProvider }: {
	settings: Connections; onChange(settings: Connections): void; provider: Provider; choices?: Provider[]
	activeProvider?: string; onUseProvider?(id: keyof typeof tutorModels): void
}) {
	const [provider, setProvider] = useState(initialProvider)
	const keyId = useId()
	const [key, setKey] = useState('')
	const [feedback, setFeedback] = useState('')
	const [error, setError] = useState('')
	const [saving, setSaving] = useState<'save' | 'delete' | null>(null)
	const [replacing, setReplacing] = useState(false)
	const request = useRef<AbortController | null>(null)
	useEffect(() => () => request.current?.abort(), [])
	const configured = (id: Provider) => settings.providers[id] || settings.speech[id]
	const info = providers[provider]
	const connected = configured(provider)
	const voice = provider === 'sarvam' || provider === 'gnani'
	const keyLink = 'url' in info && <ExternalLink href={info.url}>Get {provider === 'anthropic' || provider === 'openai' ? 'an' : 'a'} {info.label} API key</ExternalLink>

	async function save(value: string) {
		const controller = new AbortController()
		request.current = controller
		setSaving(value ? 'save' : 'delete'); setFeedback(''); setError('')
		try {
			await callLocal('keys', { provider, key: value }, controller.signal)
			setKey('')
			setReplacing(false)
			setFeedback(value ? 'Key saved on this computer.' : 'Key deleted from this computer.')
			try { onChange(await getConnectionStatus(controller.signal, true)) }
			catch { if (!controller.signal.aborted) setError('The key update was saved, but connection status couldn’t refresh. Reopen the settings to check it.') }
		} catch (cause) {
			if (!controller.signal.aborted) setError(message(cause, 'Could not save the key.'))
		} finally {
			if (!controller.signal.aborted) setSaving(null)
		}
	}

	return <form className="connection-stack" onSubmit={(event) => { event.preventDefault(); if (key.trim()) void save(key.trim()) }}>
		{choices && <ConnectionChoice title={voice ? 'Voice provider' : 'API provider'}
			help={voice && 'Your voice provider receives audio for transcription or reply text to read aloud.'}
			value={provider} disabled={!!saving} options={choices}
			optionLabel={id => providers[id].label + (configured(id) ? ' · key configured' : '')}
			onChange={id => { setProvider(id); setReplacing(false); setKey(''); setFeedback(''); setError('') }} />}
		{settings.canSaveKeys ? connected && !replacing ? <>
			<p className={note} role="status">{info.label} API key configured</p>
			<div className="connection-key-actions">
				<Button type="button" size="sm" variant="outline" disabled={!!saving}
					onClick={() => { setReplacing(true); setFeedback(''); setError('') }}>Replace key</Button>
				<ConfirmAction key={provider} label="Delete key" keepLabel="Keep key" disabled={!!saving}
					description={`Delete the ${info.label} API key from this computer? You’ll need to enter it again to use it here.`}
					onConfirm={() => void save('')} />
			</div>
		</> : <div className={label}>
			<div className="flex items-center gap-1">
				<label htmlFor={keyId}>{connected ? `Replace ${info.label} API key` : `${info.label} API key`}</label>
				<Popover>
					<PopoverTrigger aria-label={`Help with the ${info.label} API key`} render={<Button type="button" variant="ghost" size="icon-sm" />}>
						<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
					</PopoverTrigger>
					<PopoverContent side="top" align="start" aria-label={`${info.label} API key help`} className="app-ui w-56 max-w-[var(--available-width)] gap-2 p-4">
						<p className={note}>Keys are stored in a private settings file on this computer.</p>
						{keyLink}
					</PopoverContent>
				</Popover>
			</div>
			<Input id={keyId} className="min-w-0" type="password" autoComplete="off" maxLength={1024} value={key} disabled={!!saving} onChange={(event) => setKey(event.target.value)} />
			<div className={actions}>
				<Button type="submit" size="sm" disabled={!key.trim() || !!saving}>{saving ? 'Saving…' : 'Save key'}</Button>
				{replacing && <Button type="button" size="sm" variant="ghost" disabled={!!saving}
					onClick={() => { setReplacing(false); setKey(''); setError('') }}>Cancel</Button>}
			</div>
		</div> : <>
			<p className={note}>{connected ? <>The key is configured. To change it in development, update <code>{info.variable}</code> in <code>.dev.vars</code> and restart the server.</>
				: <>For development, set <code>{info.variable}</code> in <code>.dev.vars</code> and restart the server. The local launcher lets you save it here.</>}</p>
			{keyLink}
		</>}
		{connected && onUseProvider && (provider === 'openai' || provider === 'anthropic' || provider === 'google') &&
			(activeProvider === provider ? <p className={note}>Selected for tutoring</p>
				: <Button type="button" size="sm" variant="secondary" disabled={!!saving} onClick={() => onUseProvider(provider)}>Use for tutoring</Button>)}
		{feedback && <p role="status" className="text-sm">{feedback}</p>}
		{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
	</form>
}

function McpConnection({ settings, checking, refresh, onAdd, onUseResult }: {
	settings: Connections; checking: boolean; refresh(): void; onAdd(name: string): void; onUseResult(result: LocalToolResult): void
}) {
	const [selected, setSelected] = useState('')
	const [tools, setTools] = useState<LocalTool[]>([])
	const [listedServer, setListedServer] = useState('')
	const [toolName, setToolName] = useState('')
	const [args, setArgs] = useState('{}')
	const [result, setResult] = useState('')
	const [error, setError] = useState('')
	const [notice, setNotice] = useState('')
	const [busy, setBusy] = useState<'list' | 'call' | null>(null)
	const running = useRef<AbortController | null>(null)
	useEffect(() => () => running.current?.abort(), [])
	const server = settings.servers.includes(selected) ? selected : settings.servers[0] ?? ''
	const tool = server === listedServer ? tools.find(item => item.name === toolName) : undefined

	function reset() {
		setTools([]); setListedServer(''); setToolName(''); setArgs('{}'); setResult(''); setError(''); setNotice('')
	}

	async function run(action: 'list' | 'call') {
		const controller = new AbortController()
		running.current = controller
		setBusy(action); setError(''); setResult('')
		if (action === 'list') reset()
		try {
			if (action === 'list') {
				const data = await callLocal<{ tools: LocalTool[]; hasMore: boolean }>('mcp', { action, server }, controller.signal)
				setTools(data.tools)
				setListedServer(server)
				setToolName(data.tools[0]?.name ?? '')
				setNotice(!data.tools.length ? 'The server responded but reported no tools.' : data.hasMore
					? 'Showing the first page of available tools.' : `Found ${data.tools.length} ${data.tools.length === 1 ? 'tool' : 'tools'}.`)
			} else {
				let values: unknown
				try { values = JSON.parse(args) } catch { throw new Error('Enter valid JSON for the tool arguments.') }
				if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error('Tool arguments must be a JSON object.')
				const data = await callLocal<{ result: unknown }>('mcp', { action, server, tool: toolName, args: values }, controller.signal)
				setResult(JSON.stringify(data.result ?? null, null, 2))
			}
		} catch (cause) {
			if (!controller.signal.aborted) setError(message(cause, action === 'list' ? 'Could not list tools.' : 'Could not run the tool.'))
		} finally {
			if (!controller.signal.aborted) setBusy(null)
		}
	}

	return <>
		<ConnectionSection title="Local MCP servers" help={<>
			<p className={note}>Listing or running tools starts the server with your account’s permissions. Choose servers you trust.</p>
			<p className={note}>{settings.canAddServers ? 'Socratica discovers local stdio servers from its settings, Claude Code and Codex.'
				: <>Development reads installed servers from <code>.socratica-mcp.json</code>. Use <code>.socratica-mcp.example.json</code> as a template, then refresh.</>}</p>
		</>}>
			{settings.serverError ? <p role="alert" className="text-sm text-destructive">{settings.serverError}</p>
				: !server && !checking && <p className={note}>No installed local servers found.{settings.canAddServers && ' Add one below or configure one in Claude Code or Codex.'}</p>}
			{server && <ConnectionChoice title="Server" value={server} options={settings.servers}
					disabled={!!busy || checking} onChange={name => { setSelected(name); reset() }} />}
			<div className={actions}>
				{server && <Button type="button" variant="secondary" size="sm" disabled={!!busy || checking} onClick={() => void run('list')}>List tools</Button>}
				<Button type="button" variant="outline" size="sm" disabled={checking || !!busy} onClick={() => { reset(); refresh() }}>{checking ? 'Refreshing…' : 'Refresh servers'}</Button>
			</div>
			{notice && <p className={note} role="status">{notice}</p>}
			{busy && <p className={note} role="status">{busy === 'list' ? 'Waiting for the server to list its tools…' : 'Waiting for the tool to finish…'}</p>}
			{error && <p className="text-sm text-destructive" role="alert">{error}</p>}
			{tool && <>
				<ConnectionChoice title="Tool" value={toolName} options={tools.map(item => item.name)} disabled={!!busy}
					onChange={name => { setToolName(name); setResult(''); setError(''); setArgs('{}') }} />
				{tool.description && <p className={note}>{tool.description}</p>}
				<label className={label}>Tool arguments (JSON)
					<Textarea value={args} onChange={(event) => setArgs(event.target.value)} disabled={!!busy} className="font-mono" />
				</label>
				{tool.inputSchema?.properties && <details>
					<summary className="cursor-pointer text-sm">Argument schema</summary>
					<pre className="mt-2 max-h-36 overflow-auto rounded-md bg-muted p-2">{JSON.stringify(tool.inputSchema, null, 2)}</pre>
				</details>}
				<Button type="button" size="sm" variant="outline" disabled={!!busy} onClick={() => void run('call')}>Run tool locally</Button>
			</>}
			{result && <div className="space-y-2">
				<h4 className="text-sm font-medium">Tool result</h4>
				<pre className="max-h-48 overflow-auto rounded-md bg-muted p-2 text-xs">{result}</pre>
				<p className={note}>Review the output for private data. Adding it to a draft does not send it; sending the message shares it with your tutor provider.</p>
				{result.length <= 12000
					? <Button type="button" size="sm" onClick={() => onUseResult({ label: toolName, text: result })}>Attach result</Button>
					: <p className={note}>This result is too large to attach. Copy just the part you need into the composer.</p>}
			</div>}
		</ConnectionSection>
		{settings.canAddServers && <AddLocalServer disabled={checking || !!busy} onAdd={name => {
			onAdd(name); setSelected(name); reset(); setNotice(`Saved ${name}. Select List tools to start it and see what it offers.`)
		}} />}
	</>
}

function AddLocalServer({ onAdd, disabled }: { onAdd(name: string): void; disabled: boolean }) {
	const [error, setError] = useState('')
	const [working, setWorking] = useState(false)
	const [open, setOpen] = useState(false)
	const [mode, setMode] = useState<'fields' | 'json'>('fields')
	const [trusted, setTrusted] = useState(false)
	const pending = useRef<AbortController | null>(null)
	useEffect(() => () => pending.current?.abort(), [])

	const formId = useId()
	return <section className="connection-stack">
		<h3 className="text-sm font-semibold"><button type="button" className="connection-disclosure" aria-expanded={open} aria-controls={formId}
			onClick={() => setOpen(!open)}>
			Manual MCP setup <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" />
		</button></h3>
		{open && <form id={formId} className="connection-stack" onSubmit={async (event) => {
			event.preventDefault()
			const form = new FormData(event.currentTarget)
			const controller = new AbortController()
			pending.current = controller
			setWorking(true); setError('')
			try {
				const config = mode === 'json' ? { config: form.get('config') } : { name: form.get('name'), command: form.get('command'),
					args: String(form.get('args')).split(/\r?\n/).filter(value => value.trim()) }
				const { name } = await callLocal<{ name: string }>('servers', { ...config, trusted }, controller.signal)
				onAdd(name)
				setOpen(false); setTrusted(false); setMode('fields')
			} catch (cause) {
				if (!controller.signal.aborted) setError(message(cause, 'Could not add the server.'))
			} finally {
				if (!controller.signal.aborted) setWorking(false)
			}
		}}>
			<p className={note}>Add a server already installed on this computer.</p>
			<ConnectionChoice title="Setup method" value={mode} disabled={working || disabled} options={['fields', 'json'] as const}
				optionLabel={value => value === 'fields' ? 'Enter server details' : 'Paste JSON config'}
				onChange={value => { setMode(value); setError(''); setTrusted(false) }} />
			{mode === 'fields' ? <>
				<label className={label}>Server name<Input name="name" required maxLength={80} disabled={working || disabled} /></label>
				<label className={label}>Executable<Input name="command" required placeholder="Executable name or full path" disabled={working || disabled} /></label>
				<label className={label}>Arguments, one per line (optional)<Textarea name="args" rows={2} disabled={working || disabled} /></label>
			</> : <label className={label}>JSON configuration
				<Textarea name="config" rows={4} required spellCheck={false} disabled={working || disabled}
					className="font-mono" placeholder={'{"mcpServers":{"my-server":{"command":"/path/to/server","args":[]}}}'} />
				<span className={note}>Paste one stdio server with a name, executable, arguments and optional working directory. Leave out tokens and environment variables; use Claude Code or Codex to configure servers that need them.</span>
			</label>}
			<label className="flex items-start gap-2 text-sm">
				<input className="mt-1" type="checkbox" checked={trusted} disabled={working || disabled} onChange={event => setTrusted(event.target.checked)} />
				I installed this server and trust it to run on my computer.
			</label>
			{error && <p className="text-sm text-destructive" role="alert">{error}</p>}
			<Button type="submit" size="sm" disabled={working || disabled || !trusted}>{working ? 'Saving…' : 'Save server'}</Button>
		</form>}
	</section>
}
