import { type FormEventHandler, type Ref, lazy, Suspense, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import type { ContextItem } from '../../shared/types/ContextItem'
import { useValue } from 'tldraw'
import { convertTldrawShapeToFocusedShape } from '../../shared/format/convertTldrawShapeToFocusedShape'
import { getAgentModelDefinition, isLocalTutor, type AgentModelName } from '../../shared/models'
import { ComposerTools, type ToolPickerView } from './ComposerTools'
import { depthCommand } from './boardDepthCommand'
import { isSphereCommand, openSphereSlice } from './SphereSliceTools'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { ChatHistory } from './chat-history/ChatHistory'
import { isEmbeddedLesson } from '../landing/lessonRoute'
import { playSphereLesson } from '../landing/spherePlayback'
import { playSphereMessage, spherePrompt } from '../landing/sphereExample'
import { WireframeFigure } from './WireframeFigure'
import { getAgentHistorySections } from './chat-history/ChatHistorySection'
import { ChatInput, type ComposerDraft } from './ChatInput'
import { getConnectionStatus, LocalConnections, tutorModels, type ConnectionSetup, type LocalToolResult } from './LocalConnections'
import { TutorModelPicker, tutorNeedsSetup, type ConnectionStatus } from './TutorOptions'
import { TooltipProvider } from './ui/tooltip'
import { OnboardingLoading, useOnboardingRoute } from './OnboardingLoading'
import './tutor-workspace.css'

const desktop = import.meta.env.MODE === 'desktop'
const Onboarding = lazy(() => import('./StudySetup'))

export type AnnotationSender = (text: string, locations: ContextItem[]) => boolean

export function ChatPanel({ requestedDraft, annotationSender }: { requestedDraft?: ComposerDraft; annotationSender: Ref<AnnotationSender> }) {
	const agent = useAgent()
	const onboarding = useOnboardingRoute()
	const inputRef = useRef<HTMLTextAreaElement>(null)
	const playback = useRef<((finish: boolean) => void) | null>(null)
	useEffect(() => () => { playback.current?.(false); playback.current = null }, [agent])
	const [toolPicker, setToolPicker] = useState<ToolPickerView>()
	const [modelPicker, setModelPicker] = useState(false)
	const [connection, setConnection] = useState<ConnectionSetup>()
	const [setupModel, setSetupModel] = useState<AgentModelName>()
	const [refreshStatus, setRefreshStatus] = useState(0)
	const [statusPending, setStatusPending] = useState(desktop)
	const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>()
	const [statusFailed, setStatusFailed] = useState(false)
	const [webSearch, setWebSearch] = useState(false)
	const [planLesson, setPlanLesson] = useState(false)
	const [attachments, setAttachments] = useState<(LocalToolResult & { id: string })[]>([])
	const history = useValue('tutor conversation history', () => agent.chat.getHistory(), [agent])
	const generating = useValue('tutor response progress', () => agent.requests.isGenerating(), [agent])
	const lessonQuestion = useValue('lesson awaiting an answer', () => {
		const state = agent.teaching.getState()
		if (!agent.teaching.getDraft() && !agent.teaching.getReviewContext() && state?.phase === 'question' && state.status !== 'playing' && state.status !== 'complete' && !agent.requests.isGenerating()) {
			return state.plan.steps[state.stepIndex].question
		}
		return undefined
	}, [agent])
	const model = useValue('connected tutor model', () => agent.modelName.getModelName(), [agent])
	const sections = useMemo(() => getAgentHistorySections(history), [history])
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

	useImperativeHandle(annotationSender, () => (text, locations) => {
		if (!depthCommand(text) && !requireTutor()) return false
		agent.voice.prepareComposerQuestion(text)
		agent.interrupt({ input: {
			source: 'user', userMessages: [text], agentMessages: [text],
			contextItems: locations, selectedShapes: [], bounds: agent.editor.getViewportPageBounds(),
		} })
		return true
	})

	useEffect(() => {
		if (!isEmbeddedLesson) return
		function playExample(event: MessageEvent) {
			if (event.origin !== location.origin || event.source !== window.parent || event.data !== playSphereMessage) return
			const input = inputRef.current
			if (input?.value !== spherePrompt || agent.chat.getHistory().length || agent.requests.isGenerating()) return
			input.form?.requestSubmit()
		}
		window.addEventListener('message', playExample)
		return () => window.removeEventListener('message', playExample)
	}, [agent])

	const handleSubmit: FormEventHandler<HTMLFormElement> = (event) => {
		event.preventDefault()
		const value = String(new FormData(event.currentTarget).get('input') ?? '').trim()
		if (!value) {
			if (generating) agent.cancel()
			return
		}
		if (isEmbeddedLesson && value === spherePrompt && !agent.chat.getHistory().length) {
			playback.current = playSphereLesson(agent, inputRef.current?.getBoundingClientRect())
			return
		}
		playback.current?.(true)
		playback.current = null
		if (isSphereCommand(value, agent.editor) && !depthCommand(value)) {
			agent.voice.takeComposerTranscript()
			const reply = openSphereSlice(agent.editor)
			agent.chat.push(
				{ type: 'prompt', promptSource: 'user', agentFacingMessage: value, userFacingMessage: value, contextItems: [], selectedShapes: [] },
				{ type: 'action', action: { _type: 'message', text: reply, complete: true, time: 0 },
					diff: { added: {}, updated: {}, removed: {} }, acceptance: 'accepted' }
			)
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
			<ChatHistory agent={agent} sections={sections} onAnswer={() => inputRef.current?.focus()}>
				{isEmbeddedLesson && !history.length && !generating && <div className="demo-chat-welcome">
					<WireframeFigure figure="sphere" tilt={-14}/>
					<h2>Let’s build a sphere together.</h2>
					<p>Send the question below and we’ll use the slices on the board to see where πr³ comes from.</p>
				</div>}
			</ChatHistory>
			<section className="composer-tray" aria-label="Message composer">
				<ChatInput requestedDraft={requestedDraft} handleSubmit={handleSubmit} inputRef={inputRef}
					lessonQuestion={lessonQuestion} onBeforeSend={text => !!depthCommand(text) || isSphereCommand(text, agent.editor) || requireTutor()} onBeforeTalk={canStartTalking}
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
		{onboarding && <Suspense fallback={<OnboardingLoading />}><Onboarding model={model} onUseModel={useConnectedModel}
			status={connectionStatus} checking={statusPending} failed={statusFailed} onChange={updateConnectionStatus}
			refresh={() => setRefreshStatus(version => version + 1)} /></Suspense>}
		{connection && <LocalConnections setup={connection} model={setupModel ?? model} onUseModel={connection === 'select-codex' ? selectModel : useConnectedModel} returnFocus={inputRef}
			onStatusChange={updateConnectionStatus} onClose={closeConnections} onUseResult={result => {
				setAttachments(previous => [...previous, { ...result, id: crypto.randomUUID() }])
				closeConnections()
			}} />}
	</TooltipProvider>
}
