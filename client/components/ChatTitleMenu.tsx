import { useContext, useRef, useState } from 'react'
import { useValue } from 'tldraw'
import { HugeiconsIcon } from '@hugeicons/react'
import { Add01Icon, Archive02Icon, ArrowDown01Icon, Clock01Icon, Copy01Icon, Delete02Icon, FolderOpenIcon, GitForkIcon, PencilEdit02Icon, PinIcon, Tick02Icon } from '@hugeicons/core-free-icons'
import type { TldrawAgentApp } from '../agent/TldrawAgentApp'
import type { ChatChange } from '../notebooks/sessions'
import { ChatSessionsContext, chatUrl } from './NotebookWorkspace'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from './ui/dropdown-menu'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from './ui/dialog'
import { Button } from './ui/button'
import { Input } from './ui/input'
import './chat-title-menu.css'

export function ChatTitleMenu({ app }: { app: TldrawAgentApp }) {
 const sessions = useContext(ChatSessionsContext)!
 const { active, notebook, chats } = sessions
 const firstQuestion = useValue('chat title from first question', () => {
  for (const item of app.agents.getAgent()?.chat.getHistory() ?? []) {
   if (item.type === 'prompt' && item.userFacingMessage?.trim()) return item.userFacingMessage.trim().split('\n')[0].slice(0, 80)
  }
  return ''
 }, [app])
 const title = active.title || firstQuestion || 'New chat'
 const [menu, setMenu] = useState(false)
 const [dialog, setDialog] = useState<'rename'|'delete'|null>(null)
 const [name, setName] = useState('')
 const [message, setMessage] = useState('')
 const [error, setError] = useState('')
 const busy = useRef(false)
 const titleButton = useRef<HTMLButtonElement>(null)
 function closeDialog() { setDialog(null); requestAnimationFrame(() => titleButton.current?.focus()) }
 function showDialog(kind: 'rename'|'delete') { setError('');setName(title);setMenu(false);setDialog(kind) }
 async function change(action: ChatChange) {
  if (busy.current) return
  busy.current = true
  try {
   app.persistence.flush()
   await sessions.change(title, action)
   if (dialog) closeDialog()
   setError('')
   setMessage(({ pin: active.pinned ? 'Chat unpinned' : 'Chat pinned', rename: 'Chat renamed', archive: 'Chat archived', delete: 'Chat deleted', fork: 'Fork opened', restore: 'Chat restored', open: '', new: '' })[action.action])
  } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)) }
  finally { busy.current = false }
 }
 function transcript() {
  const messages = [title]
  for (const item of app.agents.getAgent()?.chat.getHistory() ?? []) {
   if (item.type === 'prompt' && item.userFacingMessage) messages.push('You\n' + item.userFacingMessage)
   if (item.type === 'action' && item.action._type === 'message' && item.action.text) messages.push('Socratica\n' + item.action.text)
  }
  return messages.join('\n\n')
 }
 async function copy(text: string) {
  try { await navigator.clipboard.writeText(text);setMessage('Copied');setError('') }
  catch { setError('The browser could not copy to the clipboard.') }
 }
 function openElsewhere(windowed: boolean) {
  try { app.persistence.flush(); window.open(chatUrl(notebook.id, active.id), '_blank', windowed ? 'popup,noopener' : 'noopener') }
  catch (cause) { setError(String(cause)) }
 }
 const archive = () => change({ action: active.archived ? 'restore' : 'archive' })
 const order = [...chats].sort((a,b) => Number(!!b.pinned) - Number(!!a.pinned) || b.openedAt-a.openedAt)
 const historyRow = (s: typeof active) => <DropdownMenuItem key={s.id} onClick={() => void change({ action: 'open', id: s.id })}>
  <span className="chat-history-row-title">{s.id === active.id ? title : s.title || 'New chat'}</span>
  {s.pinned && <HugeiconsIcon icon={PinIcon} aria-label="Pinned"/>}{s.id === active.id && <HugeiconsIcon icon={Tick02Icon} aria-label="Current chat"/>}
 </DropdownMenuItem>
 return <>
  <DropdownMenu open={menu} onOpenChange={setMenu}>
   <DropdownMenuTrigger ref={titleButton} type="button" className="chat-title-trigger" aria-label={'Chat options for ' + title} title={title}>
    <span>{title}</span><HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true"/>
   </DropdownMenuTrigger>
   <DropdownMenuContent className="chat-title-menu" align="start" onKeyDownCapture={e => {
    if(e.altKey||e.ctrlKey||e.metaKey) return
    const key=e.key.toLowerCase()
    if(!['r','p','a'].includes(key)) return
    e.preventDefault();e.stopPropagation();setMenu(false)
    if(key==='r')showDialog('rename');else if(key==='p')void change({action:'pin'});else void archive()
   }}>
    <DropdownMenuItem onClick={()=>showDialog('rename')}><HugeiconsIcon icon={PencilEdit02Icon}/>Rename<DropdownMenuShortcut>R</DropdownMenuShortcut></DropdownMenuItem>
    <DropdownMenuItem onClick={()=>void change({action:'pin'})}><HugeiconsIcon icon={PinIcon}/>{active.pinned?'Unpin chat':'Pin chat'}<DropdownMenuShortcut>P</DropdownMenuShortcut></DropdownMenuItem>
    <DropdownMenuItem onClick={()=>void change({action:'fork',title,snapshot:JSON.stringify(app.persistence.serializeState())})}><HugeiconsIcon icon={GitForkIcon}/>Fork chat</DropdownMenuItem>
    <DropdownMenuSub><DropdownMenuSubTrigger><HugeiconsIcon icon={Copy01Icon}/>Copy</DropdownMenuSubTrigger><DropdownMenuSubContent className="chat-title-menu">
     <DropdownMenuItem onClick={()=>void copy(transcript())}>Copy conversation</DropdownMenuItem>
     <DropdownMenuItem onClick={()=>void copy(chatUrl(notebook.id, active.id).href)}>Copy chat link</DropdownMenuItem>
    </DropdownMenuSubContent></DropdownMenuSub>
    <DropdownMenuSub><DropdownMenuSubTrigger><HugeiconsIcon icon={FolderOpenIcon}/>Open in</DropdownMenuSubTrigger><DropdownMenuSubContent className="chat-title-menu">
     <DropdownMenuItem onClick={()=>openElsewhere(false)}>New tab</DropdownMenuItem><DropdownMenuItem onClick={()=>openElsewhere(true)}>New window</DropdownMenuItem>
    </DropdownMenuSubContent></DropdownMenuSub>
    <DropdownMenuSeparator/>
    <DropdownMenuItem onClick={()=>void archive()}><HugeiconsIcon icon={Archive02Icon}/>{active.archived?'Restore chat':'Archive'}<DropdownMenuShortcut>A</DropdownMenuShortcut></DropdownMenuItem>
    <DropdownMenuItem variant="destructive" onClick={()=>showDialog('delete')}><HugeiconsIcon icon={Delete02Icon}/>Delete</DropdownMenuItem>
   </DropdownMenuContent>
  </DropdownMenu>
  <DropdownMenu><DropdownMenuTrigger type="button" title="Chat history" aria-label="Chat history"><HugeiconsIcon icon={Clock01Icon}/></DropdownMenuTrigger>
   <DropdownMenuContent className="chat-title-menu chat-session-history" align="end">
    <DropdownMenuItem onClick={()=>void change({action:'new'})}><HugeiconsIcon icon={Add01Icon}/>New chat</DropdownMenuItem><DropdownMenuSeparator/>
    {order.filter(s=>!s.archived).map(historyRow)}
    {order.some(s=>s.archived) && <DropdownMenuSub><DropdownMenuSubTrigger><HugeiconsIcon icon={Archive02Icon}/>Archived chats</DropdownMenuSubTrigger><DropdownMenuSubContent className="chat-title-menu chat-session-history">{order.filter(s=>s.archived).map(historyRow)}</DropdownMenuSubContent></DropdownMenuSub>}
   </DropdownMenuContent>
  </DropdownMenu>
  <span className="sr-only" role="status">{message}</span>
  {error && !dialog && <div className="chat-menu-error" role="alert">{error}<button onClick={()=>setError('')} aria-label="Dismiss error">×</button></div>}
  <Dialog open={dialog !== null} onOpenChange={open=>{if(!open)closeDialog()}}><DialogContent className="chat-menu-dialog" showCloseButton={false}>
   <DialogTitle>{dialog==='rename'?'Rename chat':'Delete chat?'}</DialogTitle>
   <DialogDescription>{dialog==='rename'?'Choose a name for this conversation.':'The saved messages in “'+title+'” will be permanently deleted.'}</DialogDescription>
   <form onSubmit={e=>{e.preventDefault();void change(dialog==='rename'?{action:'rename',title:name}:{action:'delete'})}}>
    {dialog==='rename'&&<Input autoFocus aria-label="Chat name" maxLength={120} value={name} onFocus={e=>e.target.select()} onChange={e=>setName(e.target.value)}/>}
    {error && <p role="alert">{error}</p>}
    <DialogFooter><Button type="button" autoFocus={dialog==='delete'} variant="ghost" onClick={closeDialog}>Cancel</Button><Button type="submit" variant={dialog==='delete'?'destructive':'default'} disabled={dialog==='rename'&&!name.trim()}>{dialog==='rename'?'Save':'Delete chat'}</Button></DialogFooter>
   </form>
  </DialogContent></Dialog>
 </>
}
