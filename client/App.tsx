import { useCallback, useEffect, useMemo, useState } from 'react'
import {
	DefaultSizeStyle,
	DefaultStylePanel,
	ErrorBoundary,
	TLComponents,
	Tldraw,
	TldrawUiToastsProvider,
	TLUiOverrides,
	useEditor,
	useValue,
} from 'tldraw'
import { TldrawAgentApp } from './agent/TldrawAgentApp'
import {
	TldrawAgentAppContextProvider,
	TldrawAgentAppProvider,
} from './agent/TldrawAgentAppProvider'
import { ChatPanel } from './components/ChatPanel'
import type { ComposerDraft } from './components/ChatInput'
import { StudyStarters } from './components/StudyStarters'
import { NotebookSplitLayout } from './components/NotebookSplitLayout'
import { ChatPanelFallback } from './components/ChatPanelFallback'
import { NotebookWorkspace, NotebookEditorProps } from './components/NotebookWorkspace'
import { boardKey, conversationKey } from './notebooks/library'
import { CustomHelperButtons } from './components/CustomHelperButtons'
import { AgentHighlightOverlayUtil } from './overlays/AgentHighlightOverlayUtil'
import { TargetAreaTool } from './tools/TargetAreaTool'
import { customShapeUtils } from './shapes/MathShapeUtil'
import { TargetShapeTool } from './tools/TargetShapeTool'

// Customize tldraw's styles to play to the agent's strengths
DefaultSizeStyle.setDefaultValue('s')

// Custom tools for picking context items
const tools = [TargetShapeTool, TargetAreaTool]
const overlayUtils = [AgentHighlightOverlayUtil]
const overrides: TLUiOverrides = {
	tools: (editor, tools) => {
		return {
			...tools,
			'target-area': {
				id: 'target-area',
				label: 'Pick Area',
				kbd: 'c',
				icon: 'tool-frame',
				onSelect() {
					editor.setCurrentTool('target-area')
				},
			},
			'target-shape': {
				id: 'target-shape',
				label: 'Pick Shape',
				kbd: 's',
				icon: 'tool-frame',
				onSelect() {
					editor.setCurrentTool('target-shape')
				},
			},
		}
	},
}

function NotebookEditor({ notebook, onReady }: NotebookEditorProps) {
	const [app, setApp] = useState<TldrawAgentApp | null>(null)
	const [draft, setDraft] = useState<ComposerDraft>()
	const [entering, setEntering] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
	useEffect(() => {
		if (!entering) return
		const timer = window.setTimeout(() => setEntering(false), 220)
		return () => window.clearTimeout(timer)
	}, [entering])

	const handleMount = useCallback((instance: TldrawAgentApp) => {
		setApp(instance)
		onReady(instance)
	}, [onReady])
	const handleUnmount = useCallback(() => {
		setApp(null)
		onReady(null)
	}, [onReady])

	// Custom components that need the agent app's React context
	const components: TLComponents = useMemo(() => {
		return {
			StylePanel: ContextualStylePanel,
			LoadingScreen: NotebookLoading,
			HelperButtons: () =>
				app && (
					<TldrawAgentAppContextProvider app={app}>
						<CustomHelperButtons />
					</TldrawAgentAppContextProvider>
				),
		}
	}, [app])

	return (
		<TldrawUiToastsProvider>
			<NotebookSplitLayout>
				<div className="tldraw-canvas">
					<Tldraw
						persistenceKey={boardKey(notebook.id)}
						shapeUtils={customShapeUtils}
						tools={tools}
						overlayUtils={overlayUtils}
						overrides={overrides}
						components={components}
					>
						<TldrawAgentAppProvider persistenceKey={conversationKey(notebook.id)} onMount={handleMount} onUnmount={handleUnmount} />
					</Tldraw>
					{entering && <div className="notebook-entry-veil" aria-hidden="true"><NotebookLoading decorative /></div>}
					{app && <TldrawAgentAppContextProvider app={app}>
						<StudyStarters onChoose={(text) => setDraft({ id: crypto.randomUUID(), text, append: true })} />
					</TldrawAgentAppContextProvider>}
				</div>
				<ErrorBoundary fallback={ChatPanelFallback}>
					{app ? (
						<TldrawAgentAppContextProvider app={app}>
							<ChatPanel requestedDraft={draft} />
						</TldrawAgentAppContextProvider>
					) : <div className="notebook-tutor-placeholder" aria-hidden="true"><i /><i /><span /></div>}
				</ErrorBoundary>
			</NotebookSplitLayout>
		</TldrawUiToastsProvider>
	)
}

function NotebookLoading({ decorative = false }: { decorative?: boolean } = {}) {
	return <div className="app-ui notebook-loading" role={decorative ? undefined : 'status'}>
		<span>Opening notebook…</span><span className="notebook-load-track" aria-hidden="true" />
	</div>
}

function ContextualStylePanel() {
	const editor = useEditor()
	const visible = useValue('board style panel is relevant', () => editor.getSelectedShapeIds().length > 0
		|| ['draw', 'geo', 'arrow', 'text', 'note', 'line', 'highlight', 'frame'].includes(editor.getCurrentToolId()), [editor])
	return visible ? <DefaultStylePanel /> : null
}

function App() {
	return <NotebookWorkspace editor={NotebookEditor} />
}

export default App
