import { useCallback, useMemo, useState } from 'react'
import {
	DefaultSizeStyle,
	ErrorBoundary,
	TLComponents,
	Tldraw,
	TldrawUiToastsProvider,
	TLUiOverrides,
} from 'tldraw'
import { TldrawAgentApp } from './agent/TldrawAgentApp'
import {
	TldrawAgentAppContextProvider,
	TldrawAgentAppProvider,
} from './agent/TldrawAgentAppProvider'
import { HandsFreeExperience } from './components/HandsFreeExperience'
import { ChatPanel } from './components/ChatPanel'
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

function NotebookEditor({ notebook, onReady, onNewNotebook }: NotebookEditorProps) {
	const [app, setApp] = useState<TldrawAgentApp | null>(null)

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
					{app && <TldrawAgentAppContextProvider app={app}><HandsFreeExperience /></TldrawAgentAppContextProvider>}
				</div>
				<ErrorBoundary fallback={ChatPanelFallback}>
					{app && (
						<TldrawAgentAppContextProvider app={app}>
							<ChatPanel onNewNotebook={onNewNotebook} />
						</TldrawAgentAppContextProvider>
					)}
				</ErrorBoundary>
			</NotebookSplitLayout>
		</TldrawUiToastsProvider>
	)
}

function App() {
	return <NotebookWorkspace editor={NotebookEditor} />
}

export default App
