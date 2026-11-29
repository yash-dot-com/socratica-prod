import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
	AccessibilityMenu,
	DefaultMainMenu,
	DefaultActionsMenu,
	DefaultActionsMenuContent,
	DefaultQuickActions,
	DefaultQuickActionsContent,
	DefaultSizeStyle,
	DefaultStylePanel,
	type TLUiStylePanelProps,
	DefaultToolbarContent,
	OverflowingToolbar,
	MobileStylePanel,
	ToggleToolLockedButton,
	TldrawUiOrientationProvider,
	usePassThroughWheelEvents,
	useReadonly,
	EditSubmenu,
	ErrorBoundary,
	ExportFileContentSubMenu,
	ExtrasGroup,
	InputModeMenu,
	KeyboardShortcutsMenuItem,
	LanguageMenu,
	TLComponents,
	Tldraw,
	TldrawUiButton,
	TldrawUiButtonIcon,
	TldrawUiMenuGroup,
	TldrawUiMenuSubmenu,
	TldrawUiToastsProvider,
	TLUiOverrides,
	ToggleDebugModeItem,
	ToggleDynamicSizeModeItem,
	ToggleEdgeScrollingItem,
	ToggleFocusModeItem,
	ToggleGridItem,
	TogglePasteAtCursorItem,
	ToggleSnapModeItem,
	ToggleToolLockItem,
	ToggleWrapModeItem,
	useActions,
	useEditor,
	useTranslation,
	useValue,
	ViewSubmenu,
} from 'tldraw'
import { TldrawAgentApp } from './agent/TldrawAgentApp'
import {
	TldrawAgentAppContextProvider,
	TldrawAgentAppProvider,
} from './agent/TldrawAgentAppProvider'
import { OnboardingLoading } from './components/OnboardingLoading'
import { ChatPanel } from './components/ChatPanel'
import type { ComposerDraft } from './components/ChatInput'
import { StudyStarters } from './components/StudyStarters'
import { NotebookSplitLayout } from './components/NotebookSplitLayout'
import { ChatPanelFallback } from './components/ChatPanelFallback'
import { ConversationLoading } from './components/ai-elements/loading'
import { NotebookWorkspace, NotebookEditorProps } from './components/NotebookWorkspace'
import { boardKey } from './notebooks/library'
import { CustomHelperButtons } from './components/CustomHelperButtons'
import { AgentHighlightOverlayUtil } from './overlays/AgentHighlightOverlayUtil'
import { TargetAreaTool } from './tools/TargetAreaTool'
import { customShapeUtils } from './shapes/MathShapeUtil'
import { canvasThemes, canvasUser, observeCanvasAppearance } from './shapes/canvasTheme'
import { TargetShapeTool } from './tools/TargetShapeTool'
import './canvas-theme.css'

// Customize tldraw's styles to play to the agent's strengths
DefaultSizeStyle.setDefaultValue('s')

// Custom tools for picking context items
const tools = [TargetShapeTool, TargetAreaTool]
const overlayUtils = [AgentHighlightOverlayUtil]
const editorOptions = { actionShortcutsLocation: 'menu' } as const
const overrides: TLUiOverrides = {
	actions: (_editor, { 'toggle-dark-mode': _toggleDarkMode, ...actions }) => actions,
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

function NotebookEditor({ notebook, sessionStorageKey }: NotebookEditorProps) {
	const [app, setApp] = useState<TldrawAgentApp | null>(null)
	const [draft, setDraft] = useState<ComposerDraft>()

	const handleUnmount = useCallback(() => {
		setApp(null)
		setDraft(undefined)
	}, [])

	// Custom components that need the agent app's React context
	const components: TLComponents = useMemo(() => {
		return {
			MainMenu: NotebookMainMenu,
			QuickActions: BoardQuickActions,
			ActionsMenu: BoardActionsMenu,
			StylePanel: ContextualStylePanel,
			Toolbar: NotebookToolbar,
			NavigationPanel: null,
			SharePanel: BoardNavigation,
			ZoomMenu: null,
			LoadingScreen: null,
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
						licenseKey={import.meta.env.VITE_TLDRAW_LICENSE_KEY}
						persistenceKey={boardKey(notebook.id)}
						shapeUtils={customShapeUtils}
						themes={canvasThemes}
						user={canvasUser}
						tools={tools}
						options={editorOptions}
						overlayUtils={overlayUtils}
						overrides={overrides}
						components={components}
					>
						<TldrawAgentAppProvider persistenceKey={sessionStorageKey} onMount={setApp} onUnmount={handleUnmount} />
					</Tldraw>
					{app && <TldrawAgentAppContextProvider app={app}>
						<StudyStarters onChoose={(text) => setDraft({ id: crypto.randomUUID(), text, append: true })} />
					</TldrawAgentAppContextProvider>}
				</div>
				<ErrorBoundary key={sessionStorageKey} fallback={ChatPanelFallback}>
					{app ? (
						<TldrawAgentAppContextProvider app={app}>
							<ChatPanel requestedDraft={draft} />
						</TldrawAgentAppContextProvider>
					) : <><ConversationLoading /><OnboardingLoading /></>}
				</ErrorBoundary>
			</NotebookSplitLayout>
		</TldrawUiToastsProvider>
	)
}

function NotebookMainMenu() {
	return (
		<DefaultMainMenu>
			<TldrawUiMenuGroup id="basic">
				<EditSubmenu />
				<ViewSubmenu />
				<ExportFileContentSubMenu />
				<ExtrasGroup />
			</TldrawUiMenuGroup>
			<TldrawUiMenuGroup id="preferences">
				<TldrawUiMenuSubmenu id="preferences" label="menu.preferences">
					<TldrawUiMenuGroup id="preferences-actions">
						<ToggleSnapModeItem />
						<ToggleToolLockItem />
						<ToggleGridItem />
						<ToggleWrapModeItem />
						<ToggleFocusModeItem />
						<ToggleEdgeScrollingItem />
						<ToggleDynamicSizeModeItem />
						<TogglePasteAtCursorItem />
						<ToggleDebugModeItem />
					</TldrawUiMenuGroup>
					<TldrawUiMenuGroup id="user-interface-submenus">
						<AccessibilityMenu />
						<InputModeMenu />
					</TldrawUiMenuGroup>
				</TldrawUiMenuSubmenu>
				<LanguageMenu />
				<KeyboardShortcutsMenuItem />
			</TldrawUiMenuGroup>
		</DefaultMainMenu>
	)
}

function useCompactBoardActions() {
	const editor = useEditor()
	return useValue('compact board actions', () => editor.getViewportScreenBounds().w <= 435, [editor])
}

function BoardQuickActions() {
	const compact = useCompactBoardActions()
	const readonly = useReadonly()
	return compact && !readonly ? null : <DefaultQuickActions />
}

function BoardActionsMenu() {
	const compact = useCompactBoardActions()
	return <DefaultActionsMenu>
		{compact && <DefaultQuickActionsContent />}
		<DefaultActionsMenuContent />
	</DefaultActionsMenu>
}

function NotebookToolbar() {
	const editor = useEditor()
	const compact = useValue('short notebook canvas', () => {
		const { w, h } = editor.getViewportScreenBounds()
		return h < (w >= 840 ? 350 : 320)
	}, [editor])
	const orientation = compact ? 'horizontal' : 'vertical'
	const readonly = useReadonly()
	const activeTool = useValue('active drawing tool', () => editor.getCurrentToolId(), [editor])
	const ref = useRef<HTMLDivElement>(null)
	usePassThroughWheelEvents(ref)

	return <TldrawUiOrientationProvider orientation={orientation} tooltipSide={compact ? 'top' : 'right'}>
		<div ref={ref} className={`tlui-main-toolbar tlui-main-toolbar--${orientation}`}>
			<div className="board-drawing-dock">
				<OverflowingToolbar orientation={orientation} sizingParentClassName="tlui-main-toolbar"
					minItems={2} minSizePx={compact ? 340 : 240} maxItems={8} maxSizePx={compact ? 600 : 540}>
					<DefaultToolbarContent />
				</OverflowingToolbar>
				{!readonly && <div className="board-drawing-options">
					<MobileStylePanel />
					<ToggleToolLockedButton activeToolId={activeTool} />
				</div>}
			</div>
		</div>
	</TldrawUiOrientationProvider>
}

function BoardNavigation() {
	const editor = useEditor()
	const zoomPercent = useValue('zoom percentage', () => Math.round(editor.getZoomLevel() * 100), [editor])
	const actions = useActions()
	const msg = useTranslation()
	const zoomOut = msg('action.zoom-out')
	const zoomIn = msg('action.zoom-in')
	return <div className="board-navigation-buttons" role="group" aria-label={msg('navigation-zone.title')}>
		<TldrawUiButton type="icon" title={zoomOut} aria-label={zoomOut} onClick={() => actions['zoom-out'].onSelect('navigation-zone')}>
			<TldrawUiButtonIcon small icon="minus" />
		</TldrawUiButton>
		<span className="board-zoom-percentage" title={msg('navigation-zone.zoom')}>{zoomPercent}%</span>
		<TldrawUiButton type="icon" title={zoomIn} aria-label={zoomIn} onClick={() => actions['zoom-in'].onSelect('navigation-zone')}>
			<TldrawUiButtonIcon small icon="plus" />
		</TldrawUiButton>
	</div>
}

function ContextualStylePanel({ isMobile }: TLUiStylePanelProps) {
	return isMobile ? <DefaultStylePanel isMobile /> : null
}

function App() {
	useLayoutEffect(observeCanvasAppearance, [])
	return <NotebookWorkspace editor={NotebookEditor} />
}

export default App
