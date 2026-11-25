import { FormEventHandler, ReactNode, useEffect, useState } from 'react'
import { ArrowUp, AtSign, Brain, ChevronDown, MousePointer2, Scan, Square } from 'lucide-react'
import { useValue } from 'tldraw'
import { AGENT_MODEL_DEFINITIONS, AgentModelName } from '../../shared/models'
import { useAgent } from '../agent/TldrawAgentAppProvider'
import { ContextItemTag } from './ContextItemTag'
import { VoiceControls, VoiceStatus } from './VoiceControls'
import { TeachingControls } from './TeachingControls'
import { SelectionTag } from './SelectionTag'
import { Button } from './ui/button'
import { Card, CardContent } from './ui/card'
import { Textarea } from './ui/textarea'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'

export function ChatInput({ handleSubmit, inputRef, requestedDraft, connections }: {
 connections?: ReactNode
 requestedDraft?: { id: string; text: string }
 forceTyping?: boolean
 onNewChat?: () => void
 newChatLabel?: string
 handleSubmit: FormEventHandler<HTMLFormElement>
 inputRef: React.RefObject<HTMLTextAreaElement | null>
}) {
 const agent = useAgent()
 const { editor } = agent
 const [inputValue, setInputValue] = useState('')
 useEffect(() => {
  if (!requestedDraft) return
  setInputValue(requestedDraft.text)
  const frame = requestAnimationFrame(() => inputRef.current?.focus())
  return () => cancelAnimationFrame(frame)
 }, [requestedDraft, inputRef])
 const isGenerating = useValue('isGenerating', () => agent.requests.isGenerating(), [agent])
 const isContextToolActive = useValue('isContextToolActive', () => ['target-shape','target-area'].includes(editor.getCurrentToolId()), [editor])
 const selectedShapes = useValue('selectedShapes', () => editor.getSelectedShapes(), [editor])
 const contextItems = useValue('contextItems', () => agent.context.getItems(), [agent])
 const modelName = useValue('modelName', () => agent.modelName.getModelName(), [agent])
 const stop = isGenerating && !inputValue.trim()
 const pick = (tool: string) => { editor.setCurrentTool(tool); editor.focus() }
 return <Card className="chat-composer gap-0 bg-[#fbfbfc] py-0 shadow-[var(--shadow-composer)] hover:border-[#dedee3] hover:bg-[#f7f8fa]"><CardContent className="p-3">
  <TeachingControls />
  <VoiceStatus onEditQuestion={(text) => { setInputValue(text); inputRef.current?.focus() }} />
  <form onSubmit={event => { handleSubmit(event); setInputValue('') }}>
   {(selectedShapes.length > 0 || contextItems.length > 0) && <div className="prompt-tags mb-2 px-1">
    {selectedShapes.length > 0 && <SelectionTag onClick={() => editor.selectNone()} />}
    {contextItems.map((item,index) => <ContextItemTag editor={editor} item={item} key={index} onClick={() => agent.context.remove(item)} />)}
   </div>}
   <Textarea ref={inputRef} rows={2} name="input" aria-label="Message Socratica" placeholder="Ask about anything on the board" autoComplete="off" value={inputValue} onChange={event => setInputValue(event.target.value)}
    className="min-h-12 max-h-40 resize-none rounded-none border-0 bg-transparent px-1 py-1.5 leading-6 shadow-none focus-visible:border-transparent focus-visible:ring-0"
    onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} />
   <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
    <div className="flex min-w-0 flex-1 items-center gap-1">
     <DropdownMenu><Tooltip><TooltipTrigger asChild><DropdownMenuTrigger asChild><Button type="button" variant={isContextToolActive ? 'secondary' : 'ghost'} size="icon" aria-label="Add board context"><AtSign /></Button></DropdownMenuTrigger></TooltipTrigger><TooltipContent className="app-ui">Add board context</TooltipContent></Tooltip>
      <DropdownMenuContent className="app-ui" align="start"><DropdownMenuLabel>Board context</DropdownMenuLabel><DropdownMenuItem onSelect={() => pick('target-shape')}><MousePointer2 />Pick shapes</DropdownMenuItem><DropdownMenuItem onSelect={() => pick('target-area')}><Scan />Pick area</DropdownMenuItem>{isContextToolActive && <><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => pick('select')}>Cancel selection</DropdownMenuItem></>}</DropdownMenuContent>
     </DropdownMenu>
     <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="sm" className="h-9 min-w-0 shrink gap-1.5 px-2 text-xs has-[>svg]:px-2" aria-label="Choose model"><Brain /><span className="truncate">{modelName}</span><ChevronDown /></Button></DropdownMenuTrigger>
      <DropdownMenuContent className="app-ui max-h-80 w-56 max-w-[calc(100vw-2rem)] overflow-y-auto p-1.5" align="start" sideOffset={8}>
       <DropdownMenuLabel className="px-3 py-2 text-xs text-muted-foreground">Model</DropdownMenuLabel>
       <DropdownMenuRadioGroup className="space-y-0.5" value={modelName} onValueChange={value => agent.modelName.setModelName(value as AgentModelName)}>
        {Object.values(AGENT_MODEL_DEFINITIONS).map(model => <DropdownMenuRadioItem key={model.name} value={model.name} title={model.name}><span className="min-w-0 truncate">{model.name}</span></DropdownMenuRadioItem>)}
       </DropdownMenuRadioGroup>
      </DropdownMenuContent>
     </DropdownMenu>
     {connections}
    </div>
    <div className="flex items-center gap-1">
     <VoiceControls typing primary={!inputValue && !isGenerating} onToggleTyping={() => inputRef.current?.focus()} />
     <Button type="submit" size="icon" disabled={!inputValue.trim() && !isGenerating} aria-label={stop ? 'Stop response' : 'Send message'}>{stop ? <Square /> : <ArrowUp />}</Button>
    </div>
   </div>
  </form>
 </CardContent></Card>
}
