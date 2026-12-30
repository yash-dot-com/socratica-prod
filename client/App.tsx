import type { AgentModelName } from '../shared/models'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
	AccessibilityMenu,
	ArrangeMenuSubmenu,
	ClipboardMenuGroup,
	ConversionsMenuGroup,
	DefaultContextMenu,
	EditMenuSubmenu,
	ReorderMenuSubmenu,
	SelectAllMenuItem,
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
	iconTypes,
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
import { ChatSidebar, ChatBoardMenu } from './components/ChatSidebar'
import { ChatPanel, type ChatDraft } from './components/ChatPanel'
import type { ComposerDraft } from './components/ChatInput'
import { StudyStarters } from './components/StudyStarters'
import { NotebookSplitLayout } from './components/NotebookSplitLayout'
import { ChatPanelFallback } from './components/ChatPanelFallback'
import { ConversationLoading } from './components/ai-elements/loading'
import { NotebookWorkspace, NotebookEditorProps } from './components/NotebookWorkspace'
import { boardKey } from './notebooks/library'
import { INITIAL_SESSION, readSessions } from './notebooks/sessions'
import { LessonPreview } from './teaching/LessonPreview'
import { CustomHelperButtons } from './components/CustomHelperButtons'
import { AgentHighlightOverlayUtil } from './overlays/AgentHighlightOverlayUtil'
import { TargetAreaTool } from './tools/TargetAreaTool'
import { customShapeUtils } from './shapes/MathShapeUtil'
import { canvasThemes, canvasUser, observeCanvasAppearance } from './shapes/canvasTheme'
import { TargetShapeTool } from './tools/TargetShapeTool'
import boardIcons from './tldraw-icons.svg?url'
import './canvas-theme.css'

// Customize tldraw's styles to play to the agent's strengths
DefaultSizeStyle.setDefaultValue('s')

// Custom tools for picking context items
const tools = [TargetShapeTool, TargetAreaTool]
const boardAssetUrls = { icons: Object.fromEntries(iconTypes.map(id => [id, `${boardIcons}#${id}`])) }
const overlayUtils = [AgentHighlightOverlayUtil]
const editorOptions = { actionShortcutsLocation: 'menu', maxPages: 1000 } as const
const overrides: TLUiOverrides = {
	actions: (_editor, { 'toggle-dark-mode': _toggleDarkMode,
		'change-page-next': _next, 'change-page-prev': _prev, 'move-to-new-page': _move, ...actions }) => actions,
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

function NotebookEditor({ notebook, sessionStorageKey, active, chats, onChange }: NotebookEditorProps) {
	const [mounted, setApp] = useState<TldrawAgentApp | null>(null)
	const app = mounted?.options.persistenceKey === sessionStorageKey ? mounted : null
	const previousModel = useRef<AgentModelName>(undefined)
	const drafts = useRef(new Map<string, ChatDraft>())
	const [draft, setDraft] = useState<ComposerDraft>()
	const [settingsOpen, setSettingsOpen] = useState(false)
	useLayoutEffect(() => {
		if (!app) return
		const retired = readSessions(localStorage).filter(chat => chat.deleted && chat.notebookId === notebook.id)
		if (!retired.length) return
		const editor = app.editor
		const retainedPages = new Set(chats.filter(chat => chat.notebookId === notebook.id).map(chat => chat.pageId))
		const pages = editor.getPages().filter(page => !retainedPages.has(page.id) && retired.some(chat =>
			page.id === chat.pageId || (page.meta.chatId ?? INITIAL_SESSION) === chat.id))
		if (!pages.length) return
		editor.run(() => {
			// tldraw requires a surviving page, including when the last chat is deleted.
			if (pages.length === editor.getPages().length && active.pageId && !editor.getPage(active.pageId)) {
				editor.createPage({ id: active.pageId, name: active.title || 'Chat', meta: { chatId: active.id } })
			}
			for (const page of pages) editor.deletePage(page.id)
		}, { history: 'ignore' })
		editor.clearHistory()
	}, [app, chats, notebook.id, active.id, active.pageId, active.title])
	useLayoutEffect(() => {
		if (!app) return
		const { editor } = app
		const agent = app.agents.getAgent()!
		const pageId = active.pageId
		if (pageId) {
			const fresh = !editor.getPage(pageId)
			editor.run(() => {
				if (fresh) {
					editor.createPage({ id: pageId, name: active.title || `Chat ${editor.getPages().length + 1}`, meta: { chatId: active.id } })
					if (previousModel.current) agent.modelName.setModelName(previousModel.current)
				}
				editor.setCurrentPage(pageId)
				editor.setCurrentTool('select')
			}, { history: 'ignore' })
			// tldraw's undo stack is shared across pages. Never undo a different chat's edits.
			editor.clearHistory()
		}
	}, [app, sessionStorageKey, active.pageId, active.id])

	const handleUnmount = useCallback(() => {
		setApp(null)
		setDraft(undefined)
	}, [])

	// Custom components that need the agent app's React context
	const components: TLComponents = useMemo(() => {
		return {
			MainMenu: NotebookMainMenu,
			PageMenu: ChatBoardMenu,
			ContextMenu: BoardContextMenu,
			QuickActions: BoardQuickActions,
			ActionsMenu: BoardActionsMenu,
			StylePanel: ContextualStylePanel,
			Toolbar: NotebookToolbar,
			NavigationPanel: null,
			SharePanel: BoardNavigation,
			ZoomMenu: null,
			LoadingScreen: null,
			OnTheCanvas: () => app && (
				<TldrawAgentAppContextProvider app={app}>
					<LessonPreview />
				</TldrawAgentAppContextProvider>
			),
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
			<ChatSidebar onSettings={() => setSettingsOpen(true)} app={app} active={active} chats={chats} onChange={(next, selected) => {
				if (app && selected.id !== active.id) {
					previousModel.current = app.agents.getAgent()?.modelName.getModelName()
				}
				onChange(next, selected)
			}} />
			<main className="notebook-stage">
				<NotebookSplitLayout>
					<div className="tldraw-canvas">
						<Tldraw
							licenseKey={import.meta.env.VITE_TLDRAW_LICENSE_KEY}
							assetUrls={boardAssetUrls}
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
						{app && chats.length === 1 && <TldrawAgentAppContextProvider app={app}>
							<StudyStarters onChoose={(text) => setDraft({ id: crypto.randomUUID(), text, append: true })} />
						</TldrawAgentAppContextProvider>}
					</div>
					<ErrorBoundary key={sessionStorageKey} fallback={ChatPanelFallback}>
						{app ? (
							<TldrawAgentAppContextProvider app={app}>
								<ChatPanel requestedDraft={draft} drafts={drafts.current} chatKey={sessionStorageKey}
									settingsOpen={settingsOpen} onCloseSettings={() => setSettingsOpen(false)} />
							</TldrawAgentAppContextProvider>
						) : <ConversationLoading />}
					</ErrorBoundary>
				</NotebookSplitLayout>
			</main>
		</TldrawUiToastsProvider>
	)
}

function BoardContextMenu() {
	return <DefaultContextMenu>
		<TldrawUiMenuGroup id="modify"><EditMenuSubmenu /><ArrangeMenuSubmenu /><ReorderMenuSubmenu /></TldrawUiMenuGroup>
		<ClipboardMenuGroup /><ConversionsMenuGroup />
		<TldrawUiMenuGroup id="select-all"><SelectAllMenuItem /></TldrawUiMenuGroup>
	</DefaultContextMenu>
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
	const readonly = useReadonly()
	const activeTool = useValue('active drawing tool', () => editor.getCurrentToolId(), [editor])
	const ref = useRef<HTMLDivElement>(null)
	usePassThroughWheelEvents(ref)

	return <TldrawUiOrientationProvider orientation="horizontal" tooltipSide="top">
		<div ref={ref} className="tlui-main-toolbar tlui-main-toolbar--horizontal">
			<div className="board-drawing-dock">
				<OverflowingToolbar orientation="horizontal" sizingParentClassName="tlui-main-toolbar"
					minItems={2} minSizePx={340} maxItems={8} maxSizePx={600}>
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
