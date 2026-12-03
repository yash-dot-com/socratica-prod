import { desktopAssetUrls } from './desktopAssets'
import { useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
	AccessibilityMenu,
	DefaultMainMenu,
	DefaultActionsMenuContent,
	DefaultQuickActions,
	DefaultQuickActionsContent,
	DefaultSizeStyle,
	DefaultColorStyle,
	DefaultDashStyle,
	DefaultFillStyle,
	DefaultStylePanel,
	ReadonlySharedStyleMap,
	type TLUiStylePanelProps,
	type Editor,
	type TLShape,
	TldrawUiMenuItem,
	TldrawUiPopover,
	TldrawUiPopoverTrigger,
	TldrawUiPopoverContent,
	TldrawUiDropdownMenuRoot,
	TldrawUiDropdownMenuTrigger,
	TldrawUiDropdownMenuContent,
	TldrawUiMenuContextProvider,
	GeoShapeGeoStyle,
	getColorValue,
	type TLUiTranslationKey,
	TldrawUiOrientationProvider,
	useTldrawUiOrientation,
	usePassThroughWheelEvents,
	useRelevantStyles,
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
	useTools,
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
import { ChatPanel, type AnnotationSender } from './components/ChatPanel'
import { BoardTextFormatting } from './components/BoardTextFormatting'
import { AnnotationBar, AnnotationPins } from './components/AnnotationControls'
import { PointComments } from './components/PointComments'
import type { ComposerDraft } from './components/ChatInput'
import { StudyStarters } from './components/StudyStarters'
import { NotebookSplitLayout, ResetChatLayoutContext } from './components/NotebookSplitLayout'
import { BoardToolbarGrip, saveToolbarPosition, toolbarAt, toolbarOrigin, toolbarPosition } from './components/BoardToolbarGrip'
import { BoardToolbarSurface, navigateDrawingTools } from './components/BoardToolbarSurface'
import { BoardControlPod, BoardMenuPanel, resetControlPositions } from './components/BoardControlPod'
import { Orbit } from 'lucide-react'
import { dockEdges } from './components/workspaceDock'
import { ChatPanelFallback } from './components/ChatPanelFallback'
import { ChatTitleMenu } from './components/ChatTitleMenu'
import { ConversationLoading } from './components/ai-elements/loading'
import { WorkspaceLibraryNavigation, useNotebookNavigation, useRegisterNotebook } from './components/WorkspaceLibraryNavigation'
import { ChatSessionsContext, NotebookWorkspace, NotebookEditorProps } from './components/NotebookWorkspace'
import { boardKey } from './notebooks/library'
import { watchNotebookPreview } from './notebooks/previews'
import { receiveLandingBoard } from './landing/boardTransfer'
import { isEmbeddedLesson, isSphereWorkspace } from './landing/lessonRoute'
import { fitSpherePreview, installSphereLesson, SphereSpacingMenuItem } from './landing/LandingBoard'
import { CustomHelperButtons } from './components/CustomHelperButtons'
import { AgentHighlightOverlayUtil } from './overlays/AgentHighlightOverlayUtil'
import { TargetAreaTool } from './tools/TargetAreaTool'
import { customShapeUtils } from './shapes/MathShapeUtil'
import { canvasThemes, canvasUser, notePaper, observeCanvasAppearance } from './shapes/canvasTheme'
import { TargetShapeTool } from './tools/TargetShapeTool'
import { AnnotationTool } from './tools/AnnotationTool'
import { SquareTool } from './tools/SquareTool'
import { styledBoardShapes } from './shapes/boardTextSizing'
import { LineEndpointBindingUtil, restoreLineConnections } from './shapes/lineConnections'
import { customColorStyle, isHexColor, penColor, selectedColorShapes, shapeColor } from './shapes/customColor'
import { BoardColorWheel } from './components/BoardColorWheel'
import { BoardOrbitTool, BoardPerspectiveInteraction } from './components/BoardPerspective'
import { BoardDotGrid } from './components/BoardDotGrid'
import { openSphereSlice, SphereSliceShortcut } from './components/SphereSliceTools'
import { deleteSelectedAnnotation } from './tools/annotations'
import './canvas-theme.css'

// Customize tldraw's styles to play to the agent's strengths
DefaultSizeStyle.setDefaultValue('s')

// Custom tools for picking context items
const tools = [BoardOrbitTool, TargetShapeTool, TargetAreaTool, AnnotationTool, SquareTool]
const boardShapeUtils = [...customShapeUtils, ...styledBoardShapes]
const boardBindingUtils = [LineEndpointBindingUtil]
const overlayUtils = [AgentHighlightOverlayUtil]
const editorOptions = {
	actionShortcutsLocation: 'menu',
	rightClickPanning: false,
	edgeScrollSpeed: 0,
	gridSteps: [
		{ min: -1, mid: .12, step: 32 },
		{ min: .10, mid: .38, step: 8 },
		{ min: .45, mid: .95, step: 2 },
		{ min: 1.6, mid: 2.4, step: 1 },
	],
} as const
const gridPreferenceKey = 'socratica:board-grid'
function annotationVisibility(shape: TLShape, editor: Editor) {
	if (shape.meta.annotationPoint === true) return 'hidden'
	return shape.meta.annotation && editor.getInstanceState().meta.annotationsHidden ? 'hidden' : 'inherit'
}
function initializeTools(editor: Editor) {
	document.querySelector('.workspace-loading')?.remove()
	receiveLandingBoard(editor)
	if (isSphereWorkspace) installSphereLesson(editor)
	let showGrid = true
	if (!isEmbeddedLesson) try { showGrid = localStorage.getItem(gridPreferenceKey) !== 'off' } catch { /* Use dotted paper by default. */ }
	editor.updateInstanceState({ isToolLocked: true, isGridMode: showGrid })
	const stopConnections = restoreLineConnections(editor)
	const stopColors = editor.sideEffects.registerBeforeCreateHandler('shape', shape => {
		if ('color' in shape.props && shape.props.color === customColorStyle && !isHexColor(shape.meta.customColor)) {
			return { ...shape, meta: { ...shape.meta, customColor: penColor(editor) } }
		}
		return shape
	})
	return () => { stopColors(); stopConnections() }
}
const overrides: TLUiOverrides = {
	actions: (editor, { 'toggle-dark-mode': _toggleDarkMode, ...actions }) => ({
		...actions,
		'toggle-grid': {
			...actions['toggle-grid'],
			onSelect(source) {
				actions['toggle-grid'].onSelect(source)
				if (!isEmbeddedLesson) try {
					localStorage.setItem(gridPreferenceKey, editor.getInstanceState().isGridMode ? 'on' : 'off')
				} catch { /* The grid still works when storage is unavailable. */ }
			},
		},
		delete: {
			...actions.delete,
			onSelect(source) {
				if (editor.isIn('annotation')) deleteSelectedAnnotation(editor)
				else actions.delete.onSelect(source)
			},
		},
	}),
	tools: (editor, tools) => {
		return {
			...tools,
			square: {
				id: 'square', label: 'Square', icon: tools.rectangle.icon, kbd: 'shift+r',
				onSelect: () => editor.setCurrentTool('square'),
			},
			triangle: { ...tools.triangle, kbd: 'shift+t' },
			diamond: { ...tools.diamond, kbd: 'shift+j' },
			'rhombus-2': { ...tools['rhombus-2'], label: 'Slanted diamond' },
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

function BoardCanvasContent() {
	return <><BoardPerspectiveInteraction/><SphereSliceShortcut/></>
}

function NotebookEditor({ notebook, sessionStorageKey }: NotebookEditorProps) {
	const [app, setApp] = useState<TldrawAgentApp | null>(null)
	useRegisterNotebook(notebook.id, app)
	const mountBoard = useCallback((editor: Editor) => {
		const cleanTools = initializeTools(editor)
		const stopPreview = isSphereWorkspace ? undefined : watchNotebookPreview(editor, notebook.id)
		return () => { stopPreview?.(); cleanTools() }
	}, [notebook.id])
	const [draft, setDraft] = useState<ComposerDraft>()
	const [chatOpen, setChatOpen] = useState(isSphereWorkspace || new URLSearchParams(location.search).has('chat'))
	const annotationSender = useRef<AnnotationSender>(null)
	const sendAnnotations = useCallback<AnnotationSender>((text, locations) => {
		setChatOpen(true)
		return annotationSender.current?.(text, locations) ?? false
	}, [])

	useLayoutEffect(() => {
		if (!app || !new URLSearchParams(location.search).has('workspace')) return
		const params = new URLSearchParams(location.hash.slice(1))
		const text = params.get('question')?.trim()
		if (!text) return
		setDraft({ id: crypto.randomUUID(), text, append: true })
		setChatOpen(true)
		params.delete('question')
		history.replaceState(history.state, '', location.pathname + location.search + (params.size ? '#' + params : ''))
	}, [app])

	const handleUnmount = useCallback(() => {
		setApp(null)
		setDraft(undefined)
	}, [])

	const addToChat = useCallback((text: string) => {
		setChatOpen(true)
		setDraft({ id: crypto.randomUUID(), text, append: true })
	}, [])

	useLayoutEffect(() => {
		if (!app || !isEmbeddedLesson) return
		const frame = requestAnimationFrame(() => fitSpherePreview(app.editor))
		return () => cancelAnimationFrame(frame)
	}, [app])

	// Custom components that need the agent app's React context
	const components: TLComponents = useMemo(() => {
		return {
			InFrontOfTheCanvas: () => <><AnnotationPins/><PointComments/></>,
			Grid: BoardDotGrid,
			OnTheCanvas: BoardCanvasContent,
			MenuPanel: BoardMenuPanel,
			MainMenu: NotebookMainMenu,
			QuickActions: BoardQuickActions,
			ActionsMenu: BoardActionsMenu,
			StylePanel: ContextualStylePanel,
			Toolbar: () => <NotebookToolbar onSendAnnotations={sendAnnotations}/>,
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
	}, [app, sendAnnotations])

	return (
		<TldrawUiToastsProvider>
			<NotebookSplitLayout open={chatOpen} onOpenChange={setChatOpen} chatTitle={app && !isEmbeddedLesson ? <ChatTitleMenu app={app} /> : undefined} chat={
				<ErrorBoundary key={sessionStorageKey} fallback={ChatPanelFallback}>
					{app ? (
						<TldrawAgentAppContextProvider app={app}>
							<ChatPanel requestedDraft={draft} annotationSender={annotationSender}/>
						</TldrawAgentAppContextProvider>
					) : <><ConversationLoading /><OnboardingLoading /></>}
				</ErrorBoundary>
			}>
				<div className="tldraw-canvas">
					<Tldraw
						assetUrls={desktopAssetUrls}
						autoFocus={!isEmbeddedLesson}
						getShapeVisibility={annotationVisibility}
						onMount={mountBoard}
						licenseKey={import.meta.env.VITE_TLDRAW_LICENSE_KEY}
						persistenceKey={isEmbeddedLesson ? undefined : boardKey(notebook.id)}
						shapeUtils={boardShapeUtils}
						bindingUtils={boardBindingUtils}
						themes={canvasThemes}
						user={canvasUser}
						tools={tools}
						options={editorOptions}
						overlayUtils={overlayUtils}
						overrides={overrides}
						components={components}
					>
						<TldrawAgentAppProvider persistenceKey={isEmbeddedLesson ? null : sessionStorageKey} onMount={setApp} onUnmount={handleUnmount} />
					</Tldraw>
					{app && <TldrawAgentAppContextProvider app={app}>
						<StudyStarters onChoose={addToChat} />
					</TldrawAgentAppContextProvider>}
				</div>
			</NotebookSplitLayout>
		</TldrawUiToastsProvider>
	)
}

function NotebookMainMenu() {
	const editor = useEditor()
	const resetChatLayout = useContext(ResetChatLayoutContext)
	const session = useContext(ChatSessionsContext)
	const navigation = useNotebookNavigation()
	return (
		<DefaultMainMenu>
			<TldrawUiMenuGroup id="basic">
				{!isEmbeddedLesson && session && navigation && <TldrawUiMenuItem id="notebook-library" label="Back to notebooks" onSelect={() => {
					editor.blur()
					navigation.show()
				}}/>}
				<TldrawUiMenuItem id="reset-board-layout" label="Reset board layout" onSelect={() => {
					saveToolbarPosition(editor, toolbarOrigin)
					resetControlPositions(editor)
					resetChatLayout()
				}}/>
				<TldrawUiMenuSubmenu id="drawing-toolbar-position" label="Drawing toolbar position">
					{dockEdges.map(edge => <TldrawUiMenuItem key={edge} id={'toolbar-' + edge} label={'Dock ' + edge}
						onSelect={() => saveToolbarPosition(editor, toolbarAt(edge, { x: .5, y: .5 }))}/>)}
				</TldrawUiMenuSubmenu>
				{isSphereWorkspace && <SphereSpacingMenuItem/>}
				<TldrawUiMenuItem id="sphere-slice" label="Explore sphere slices" onSelect={() => { openSphereSlice(editor) }}/>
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
	const editor = useEditor()
	const count = useValue('selection count', () => editor.getSelectedShapeIds().length, [editor])
	const readonly = useReadonly()
	if (readonly) return null
	return <TldrawUiDropdownMenuRoot id="board-arrange">
		<TldrawUiDropdownMenuTrigger><TldrawUiButton type="normal" title="Arrange selected shapes">Arrange</TldrawUiButton></TldrawUiDropdownMenuTrigger>
		<TldrawUiDropdownMenuContent side="bottom" align="start" className="board-arrange-menu">
			<TldrawUiMenuContextProvider type="menu" sourceId="actions-menu">
				{compact && <DefaultQuickActionsContent />}
				{count === 0 ? <p>Select shapes to arrange them.</p> : <DefaultActionsMenuContent />}
			</TldrawUiMenuContextProvider>
		</TldrawUiDropdownMenuContent>
	</TldrawUiDropdownMenuRoot>
}

const shapeTools = [...new Set(['arrow', 'arrow-right', 'arrow-left', 'arrow-up', 'arrow-down',
	'line', 'rectangle', 'square', 'ellipse', 'triangle', 'diamond', ...GeoShapeGeoStyle.values])]
const penTools = ['draw', 'highlight', 'eraser', 'laser']
const insertTools = ['text', 'note', 'asset', 'frame']
const pointerTools = ['select', 'hand']

function ToolGroup({ label, ids, current }: { label: string; ids: readonly string[]; current: string }) {
	const tools = useTools()
	const { tooltipSide } = useTldrawUiOrientation()
	const translate = useTranslation()
	const [last, setLast] = useState(ids[0])
	const active = ids.includes(current)
	const primary = active ? current : last
	useLayoutEffect(() => {
		if (active) setLast(current)
	}, [active, current])
	const tool = tools[primary]
	const name = translate(tool.label as TLUiTranslationKey)
	return <div className="board-pointer" role="group" aria-label={label} data-active={active}>
		<TldrawUiButton type="icon" className="board-pointer-main" title={primary === 'hand' ? 'Hand · Drag to pan' : name} aria-label={name} aria-pressed={active} onClick={() => tool.onSelect('toolbar')}>
			<TldrawUiButtonIcon icon={tool.icon}/>
		</TldrawUiButton>
		<TldrawUiDropdownMenuRoot id={`board-${ids[0]}`}>
			<TldrawUiDropdownMenuTrigger>
				<TldrawUiButton type="icon" className="board-pointer-trigger" title={label}>
					<TldrawUiButtonIcon icon="chevron-down" small/>
				</TldrawUiButton>
			</TldrawUiDropdownMenuTrigger>
			<TldrawUiDropdownMenuContent className="board-tool-menu" side={tooltipSide} align="start" alignOffset={0} sideOffset={8}>
				<TldrawUiMenuContextProvider type="menu" sourceId="toolbar">
					{ids.map(id => tools[id] && <div key={id} data-current={current === id}>
						<TldrawUiMenuItem {...tools[id]} iconLeft={tools[id].icon}/>
					</div>)}
				</TldrawUiMenuContextProvider>
			</TldrawUiDropdownMenuContent>
		</TldrawUiDropdownMenuRoot>
	</div>
}

const paperChoices = { yellow: 'Lemon', orange: 'Apricot', red: 'Rose', green: 'Mint', blue: 'Sky', violet: 'Lavender' } as const

function BoardColor() {
	const editor = useEditor()
	const { tooltipSide } = useTldrawUiOrientation()
	const style = useValue('board color', () => {
		const selected = editor.getSelectedShapes()
		const note = editor.getCurrentToolId() === 'note' || (selected.length > 0 && selected.every(shape => shape.type === 'note'))
		const shared = editor.getSharedStyles().get(DefaultColorStyle)
		const name = shared?.type === 'shared' ? shared.value : editor.getStyleForNextShape(DefaultColorStyle)
		const colors = editor.getCurrentTheme().colors[editor.getColorMode()]
		const custom = name === customColorStyle ? selectedColorShapes(editor).map(shapeColor).filter(isHexColor) : []
		const color = name === customColorStyle ? custom[0] ?? penColor(editor) : getColorValue(colors, name, note ? 'noteFill' : 'solid')
		return { note, name, mixed: shared?.type === 'mixed' || new Set(custom).size > 1, color }
	}, [editor])
	const trigger = <TldrawUiButton type="icon" className="board-color" aria-label={style.note ? 'Sticky note color' : 'Color and styles'} title={style.note ? 'Sticky note color' : 'Color and styles'}>
		<span className="board-color-dot" data-mixed={style.mixed} style={{backgroundColor:style.color}}/>
		<TldrawUiButtonIcon icon="chevron-down" small/>
	</TldrawUiButton>
	return <TldrawUiPopover id="board-color" onOpenChange={open => { if (!open) editor.updateInstanceState({isChangingStyle:false}) }}>
		<TldrawUiPopoverTrigger>{trigger}</TldrawUiPopoverTrigger>
		<TldrawUiPopoverContent side={tooltipSide} align="end">
			<BoardColorWheel color={style.color}/>
			{style.note && <div className="note-color-row" role="group" aria-label="Sticky note colors">
				{(Object.keys(paperChoices) as Array<keyof typeof paperChoices>).map(color =>
					<button key={color} type="button" title={paperChoices[color]} aria-label={paperChoices[color]}
						aria-pressed={!style.mixed && style.name === color} style={{backgroundColor:notePaper[color]}}
						onClick={() => {
							editor.markHistoryStoppingPoint('change note color')
							editor.run(() => {
								editor.setStyleForSelectedShapes(DefaultColorStyle, color)
								editor.setStyleForNextShapes(DefaultColorStyle, color)
							})
						}}/>)}
			</div>}
			<BoardStylePanel showDrawingDefaults />
		</TldrawUiPopoverContent>
	</TldrawUiPopover>
}

function AnnotationIcon() {
	return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
		<path d="M2.5 12a9.5 9.5 0 1 1 9.5 9.5H4a1.5 1.5 0 0 1-1.5-1.5Z"/>
	</svg>
}

function NotebookToolbar({ onSendAnnotations }: { onSendAnnotations: AnnotationSender }) {
	const editor = useEditor()
	const readonly = useReadonly()
	const activeTool = useValue('active drawing tool', () => editor.getCurrentToolId(), [editor])
	const current = useValue('active toolbar item', () => editor.getCurrentToolId() === 'geo' ? editor.getStyleForNextShape(GeoShapeGeoStyle) : editor.getCurrentToolId(), [editor])
	const ref = useRef<HTMLDivElement>(null)
	const position = useValue('toolbar position', () => toolbarPosition.get(editor), [editor])
	const { orientation } = position
	const menuSide = orientation === 'vertical' ? (position.x < .5 ? 'right' : 'left') : (position.y < .5 ? 'bottom' : 'top')
	usePassThroughWheelEvents(ref)
	const annotationSelected = useValue('selected annotation', () => {
		const shape = editor.getOnlySelectedShape()
		return shape?.meta.annotation === true
	}, [editor])

	return <TldrawUiOrientationProvider orientation={orientation} tooltipSide={menuSide}>
		<BoardToolbarSurface toolbarRef={ref} position={position} menuSide={menuSide}>
			{!readonly && (activeTool === 'annotation' || (activeTool === 'select' && annotationSelected)) ? <AnnotationBar onSend={onSendAnnotations}/> :
			<div className="board-drawing-dock">
				<BoardToolbarGrip label="Move drawing toolbar"/>
				<div role="toolbar" aria-label="Drawing tools" aria-orientation={orientation} className="board-tool-groups"
					onKeyDown={event => navigateDrawingTools(event, orientation)}>
					<ToolGroup label="Pointer tools" ids={pointerTools} current={current}/>
					{!readonly && <>
					<ToolGroup label="Drawing tools" ids={penTools} current={current}/>
					<ToolGroup label="Shapes" ids={shapeTools} current={current}/>
					<ToolGroup label="Insert" ids={insertTools} current={current}/>
					<div className="board-pointer board-annotation" data-active={activeTool === 'annotation'}>
						<TldrawUiButton type="icon" className="board-pointer-main" title="Annotate (click to comment, drag for a region)" aria-label="Annotate" aria-pressed={activeTool === 'annotation'} onClick={() => editor.setCurrentTool(activeTool === 'annotation' ? 'select' : 'annotation')}>
							<AnnotationIcon/>
						</TldrawUiButton>
					</div>
					</>}
					<div className="board-pointer" data-active={activeTool === BoardOrbitTool.id}>
						<TldrawUiButton type="icon" className="board-pointer-main" data-board-orbit-control aria-label="3D board view"
							aria-pressed={activeTool === BoardOrbitTool.id} title="3D board view · Drag to rotate, Shift-drag to pan, Alt + arrows to rotate"
							onClick={() => editor.setCurrentTool(activeTool === BoardOrbitTool.id ? 'hand' : BoardOrbitTool.id)}>
							<Orbit size={20} strokeWidth={1.7} aria-hidden="true"/>
						</TldrawUiButton>
					</div>
					{!readonly && <BoardColor/>}
				</div>
				{!readonly && <BoardTextFormatting/>}
			</div>}
		</BoardToolbarSurface>
	</TldrawUiOrientationProvider>
}

function BoardNavigation() {
	const editor = useEditor()
	const zoomPercent = useValue('zoom percentage', () => Math.round(editor.getZoomLevel() * 100), [editor])
	const actions = useActions()
	const msg = useTranslation()
	const zoomOut = msg('action.zoom-out')
	const zoomIn = msg('action.zoom-in')
	return <BoardControlPod kind="zoom"><div className="board-navigation-buttons" role="group" aria-label={msg('navigation-zone.title')}>
		<TldrawUiButton type="icon" title={zoomOut} aria-label={zoomOut} onClick={() => actions['zoom-out'].onSelect('navigation-zone')}>
			<TldrawUiButtonIcon small icon="minus" />
		</TldrawUiButton>
		<span className="board-zoom-percentage" title={msg('navigation-zone.zoom')}>{zoomPercent}%</span>
		<TldrawUiButton type="icon" title={zoomIn} aria-label={zoomIn} onClick={() => actions['zoom-in'].onSelect('navigation-zone')}>
			<TldrawUiButtonIcon small icon="plus" />
		</TldrawUiButton>
	</div></BoardControlPod>
}

const drawingStyles = [DefaultColorStyle, DefaultFillStyle, DefaultDashStyle, DefaultSizeStyle] as const

function BoardStylePanel({ showDrawingDefaults = false }: { showDrawingDefaults?: boolean }) {
	const editor = useEditor()
	const relevantStyles = useRelevantStyles()
	const styles = useValue('board palette styles', () => {
		if (relevantStyles) return new ReadonlySharedStyleMap(
			Array.from(relevantStyles).filter(([property]) => property.id !== GeoShapeGeoStyle.id)
		)
		if (!showDrawingDefaults) return null
		return new ReadonlySharedStyleMap(drawingStyles.map(property => [
			property, { type: 'shared', value: editor.getStyleForNextShape<string>(property) },
		]))
	}, [editor, relevantStyles, showDrawingDefaults])
	return <DefaultStylePanel isMobile styles={styles} />
}

function ContextualStylePanel({ isMobile }: TLUiStylePanelProps) {
	return isMobile ? <BoardStylePanel /> : null
}

function App() {
	useLayoutEffect(observeCanvasAppearance, [])
	return <WorkspaceLibraryNavigation><NotebookWorkspace editor={NotebookEditor} /></WorkspaceLibraryNavigation>
}

export default App
