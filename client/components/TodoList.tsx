import { Check, Circle, LoaderCircle, X } from 'lucide-react'
import { useValue } from 'tldraw'
import { TodoItem } from '../../shared/types/TodoItem'
import { TldrawAgent } from '../agent/TldrawAgent'
import { Button } from './ui/button'
import { Card, CardContent } from './ui/card'

export function TodoList({ agent }: { agent: TldrawAgent }) {
 const items = useValue('todoList', () => agent.todos.getTodos(), [agent])
 if (!items.length) return null
 return <Card className="gap-0 py-0"><CardContent className="max-h-36 space-y-1 overflow-y-auto p-3"><p className="chat-text-label mb-2">Plan</p>{items.map(item => <TodoListItem key={item.id} item={item} agent={agent} />)}</CardContent></Card>
}
function TodoListItem({ item, agent }: { item: TodoItem; agent: TldrawAgent }) {
 return <div className="chat-text-detail flex min-h-6 items-start gap-2">
  {item.status === 'done' ? <Check className="mt-1.5 size-3 shrink-0" /> : item.status === 'in-progress' ? <LoaderCircle className="mt-1.5 size-3 shrink-0 animate-spin motion-reduce:animate-none" /> : <Circle className="mt-1.5 size-3 shrink-0 text-muted-foreground" />}
  <span className={`min-w-0 flex-1 py-0.5 ${item.status === 'done' ? 'text-muted-foreground line-through' : ''}`}>{item.text}</span>
  <Button variant="ghost" size="icon" className="size-6 shrink-0" aria-label={`Remove step: ${item.text}`} onClick={() => agent.todos.delete([item.id])}><X className="size-3" /></Button>
 </div>
}
