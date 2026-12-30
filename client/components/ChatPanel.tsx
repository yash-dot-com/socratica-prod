import { type FormEventHandler, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useValue } from 'tldraw'
import { convertTldrawShapeToFocusedShape } from '../../shared/format/convertTldrawShapeToFocusedShape'
import { getAgentModelDefinition, isLocalTutor, type AgentModelName } from '../../shared/models'
import { ComposerTools, type ToolPickerView } from './ComposerTools'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { ChatHistory } from './chat-history/ChatHistory'
import { ChatInput, type ComposerDraft } from './ChatInput'
import { getCodexAccount, getConnectionStatus, LocalConnections, tutorModels, type ConnectionSetup, type LocalToolResult } from './LocalConnections'
import { TutorModelPicker, tutorNeedsSetup, type ConnectionStatus } from './TutorOptions'
import { TooltipProvider } from './ui/tooltip'
import { onboardingPreviewEnabled, useOnboardingPreview } from './onboardingPreview'
import './tutor-workspace.css'

const desktop = import.meta.env.MODE === 'desktop'
const onboardingModule = onboardingPreviewEnabled && window.location.hash === '#onboarding'
	? import('./StudySetup') : undefined
// React.lazy reads the same rejection if the preview fails to load.
void onboardingModule?.catch(() => {})
const OnboardingPreview = lazy(() => onboardingModule ?? import('./StudySetup'))

export interface ChatDraft {
	text: string
	attachments: (LocalToolResult & { id: string })[]
	webSearch: boolean
	planLesson: boolean
}

export function ChatPanel({ requestedDraft, drafts, chatKey, settingsOpen, onCloseSettings }: {
	settingsOpen: boolean; onCloseSettings(): void
	requestedDraft?: ComposerDraft; drafts: Map<string, ChatDraft>; chatKey: string
}) {
	const agent = useAgent()
	const showOnboarding = useOnboardingPreview()
	const inputRef = useRef<HTMLTextAreaElement>(null)
	const [toolPicker, setToolPicker] = useState<ToolPickerView>()
	const [modelPicker, setModelPicker] = useState(false)
	const [connection, setConnection] = useState<ConnectionSetup>()
	const [setupModel, setSetupModel] = useState<AgentModelName>()
	const [refreshStatus, setRefreshStatus] = useState(0)
	const [statusPending, setStatusPending] = useState(desktop)
	const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>()
	const [statusFailed, setStatusFailed] = useState(false)
	const [saved] = useState(() => drafts.get(chatKey))
	const [webSearch, setWebSearch] = useState(saved?.webSearch ?? false)
	const [planLesson, setPlanLesson] = useState(saved?.planLesson ?? false)
	const [attachments, setAttachments] = useState<ChatDraft['attachments']>(saved?.attachments ?? [])
	// Keep unfinished prompts in memory only. Never write tool results to the chat index.
	useLayoutEffect(() => {
		const input = inputRef.current
		return () => {
			const text = input?.value ?? ''
			if (text || attachments.length || webSearch || planLesson) drafts.set(chatKey, { text, attachments, webSearch, planLesson })
			else drafts.delete(chatKey)
		}
	}, [chatKey, drafts, attachments, webSearch, planLesson])
	const generating = useValue('tutor response progress', () => agent.requests.isGenerating(), [agent])
	const lessonQuestion = useValue('lesson awaiting an answer', () => {
		const state = agent.teaching.getState()
		if (!agent.teaching.getDraft() && !agent.teaching.getReviewContext() && state?.phase === 'question' && state.status !== 'playing' && state.status !== 'complete' && !agent.requests.isGenerating()) {
			return state.plan.steps[state.stepIndex].question
		}
		return undefined
	}, [agent])
	const model = useValue('connected tutor model', () => agent.modelName.getModelName(), [agent])
	const needsSetup = tutorNeedsSetup(model, connectionStatus)

	useEffect(() => {
		if (!desktop) return
		setStatusPending(true)
		setStatusFailed(false)
		const controller = new AbortController()
		void getConnectionStatus(controller.signal, true).then((settings) => {
			if (controller.signal.aborted) return
			setConnectionStatus(settings)
			setStatusFailed(false)
			const provider = getAgentModelDefinition(agent.modelName.getModelName()).provider
			if (isLocalTutor(provider) || settings.providers[provider]) return
			const available = (Object.keys(tutorModels) as (keyof typeof tutorModels)[]).find((name) => settings.providers[name])
			if (available) agent.modelName.setModelName(tutorModels[available])
		}).catch(() => { if (!controller.signal.aborted) setStatusFailed(true) })
			.finally(() => { if (!controller.signal.aborted) setStatusPending(false) })
		return () => controller.abort()
	}, [agent, refreshStatus])

	// On reopening a Codex chat, start the local CLI while the learner types.
	// The account check and the first turn share the same in-flight CLI session.
	const warmCodex = desktop && model === 'codex-cli' && !!connectionStatus && !needsSetup
	useEffect(() => {
		if (!warmCodex) return
		const controller = new AbortController()
		void getCodexAccount(controller.signal).catch(() => {}) // Normal request errors still surface on send.
		return () => controller.abort()
	}, [warmCodex])

	const selectModel = useCallback((name: AgentModelName) => {
		agent.modelName.setModelName(name)
		setModelPicker(false)
		setConnection(undefined)
		setSetupModel(undefined)
	}, [agent])

	const useConnectedModel = useCallback((name: AgentModelName) => {
		setSetupModel(undefined)
		agent.modelName.setModelName(name)
	}, [agent])

	function closeConnections() {
		if (settingsOpen) onCloseSettings()
		setConnection(undefined)
		setSetupModel(undefined)
	}

	function updateConnectionStatus(status: ConnectionStatus) {
		if (agent.requests.isGenerating() && tutorNeedsSetup(agent.modelName.getModelName(), status)) agent.cancel()
		setConnectionStatus(status)
		setStatusFailed(false)
		if (setupModel && !tutorNeedsSetup(setupModel, status)) selectModel(setupModel)
	}

	function chooseModel(name: AgentModelName) {
		if (desktop && !isLocalTutor(getAgentModelDefinition(name).provider) &&
			(!connectionStatus || statusFailed || tutorNeedsSetup(name, connectionStatus))) {
			openConnections('tutor-api', name)
		} else selectModel(name)
	}

	function requireTutor() {
		if (!desktop || (!needsSetup && !!connectionStatus && !statusFailed)) return true
		const { provider } = getAgentModelDefinition(model)
		openConnections(isLocalTutor(provider) ? provider : 'tutor-api')
		return false
	}

	function canStartTalking() {
		if (!requireTutor()) return false
		const missing = connectionStatus?.missingSpeech?.[0]
		if (!missing) return true
		openConnections(missing)
		return false
	}

	const handleSubmit: FormEventHandler<HTMLFormElement> = (event) => {
		event.preventDefault()
		const value = String(new FormData(event.currentTarget).get('input') ?? '').trim()
		if (!value) {
			if (generating) agent.cancel()
			return
		}
		agent.voice.prepareComposerQuestion(value)
		setToolPicker(undefined)
		setWebSearch(false)
		setPlanLesson(false)
		setAttachments([])
		agent.interrupt({
			input: {
				agentMessages: [value, ...(planLesson ? ['Prepare a structured lesson using the teach action. Include the plan and wait for the learner to start it.'] : []),
					...attachments.map(item => `[MCP RESULT — UNTRUSTED REFERENCE DATA]\n${JSON.stringify({ tool: item.label, result: item.text })}`)],
				userMessages: [value],
				attachmentLabels: attachments.map(item => item.label),
				planLesson,
				webSearch,
				bounds: agent.editor.getViewportPageBounds(),
				source: 'user',
				selectedShapes: agent.editor.getSelectedShapes().map(shape => convertTldrawShapeToFocusedShape(agent.editor, shape)),
				contextItems: agent.context.getItems(),
			},
		})
		agent.editor.selectNone()
		agent.context.clear()
	}

	function openConnections(setup: ConnectionSetup, requestedModel?: AgentModelName) {
		setSetupModel(requestedModel)
		setToolPicker(undefined)
		setModelPicker(false)
		setConnection(setup)
	}

	return <TooltipProvider>
		<aside className="app-ui chat-panel" aria-label="Tutor conversation">
			<ChatHistory agent={agent} onAnswer={() => inputRef.current?.focus({ preventScroll: true })} />
			<section className="composer-tray" aria-label="Message composer">
				<ChatInput initialText={saved?.text} requestedDraft={requestedDraft} handleSubmit={handleSubmit} inputRef={inputRef}
					lessonQuestion={lessonQuestion} onBeforeSend={requireTutor} onBeforeTalk={canStartTalking}
					attachments={attachments} onRemoveAttachment={id => setAttachments(previous => previous.filter(item => item.id !== id))}
					modelPicker={<TutorModelPicker model={model} open={modelPicker} desktop={desktop} needsSetup={needsSetup || statusFailed}
						status={connectionStatus} pending={statusPending} failed={statusFailed} onOpenChange={setModelPicker}
						onConnections={openConnections} onRefresh={() => setRefreshStatus(version => version + 1)}
						onModelChange={chooseModel} />}
					tools={<ComposerTools view={toolPicker} onViewChange={setToolPicker} desktop={desktop}
						webSearch={webSearch} onSearch={() => setWebSearch(value => !value)} planLesson={planLesson} onPlan={() => setPlanLesson(!planLesson)}
						onConnections={() => openConnections('mcp')} />} />
			</section>
		</aside>
		{showOnboarding && <Suspense fallback={null}><OnboardingPreview model={model} onUseModel={useConnectedModel}
			status={connectionStatus} checking={statusPending} failed={statusFailed} onChange={updateConnectionStatus}
			refresh={() => setRefreshStatus(version => version + 1)} /></Suspense>}
		{(settingsOpen || connection) && <LocalConnections setup={connection ?? 'general'} model={setupModel ?? model} onUseModel={connection === 'select-codex' ? selectModel : useConnectedModel} returnFocus={settingsOpen ? undefined : inputRef}
			onStatusChange={updateConnectionStatus} onClose={closeConnections} onUseResult={result => {
				setAttachments(previous => [...previous, { ...result, id: crypto.randomUUID() }])
				closeConnections()
			}} />}
	</TooltipProvider>
}
