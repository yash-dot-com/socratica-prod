import { CircleIcon, LoaderCircleIcon, Tick02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useValue } from 'tldraw'
import { TodoItem } from '../../shared/types/TodoItem'
import { TldrawAgent } from '../agent/TldrawAgent'
import { ConfirmAction } from './ui/confirm-action'
import { Card, CardContent } from './ui/card'

export function TodoList({ agent }: { agent: TldrawAgent }) {
 const items = useValue('todoList', () => agent.todos.getTodos(), [agent])
 if (!items.length) return null
 return <Card className="gap-0 py-0"><CardContent className="max-h-36 space-y-1 overflow-y-auto p-2"><p className="chat-text-label mb-2">Plan</p>{items.map(item => <TodoListItem key={item.id} item={item} agent={agent} />)}</CardContent></Card>
}
function TodoListItem({ item, agent }: { item: TodoItem; agent: TldrawAgent }) {
 return <div className="chat-text-detail flex min-h-6 items-start gap-2">
  {item.status === 'done' ? <HugeiconsIcon icon={Tick02Icon} strokeWidth={2} className="mt-2 size-3 shrink-0" /> : item.status === 'in-progress' ? <HugeiconsIcon icon={LoaderCircleIcon} strokeWidth={2} className="mt-2 size-3 shrink-0 animate-spin motion-reduce:animate-none" /> : <HugeiconsIcon icon={CircleIcon} strokeWidth={2} className="mt-2 size-3 shrink-0 text-muted-foreground" />}
  <span className={`min-w-0 flex-1 py-1 ${item.status === 'done' ? 'text-muted-foreground line-through' : ''}`}>{item.text}</span>
  <ConfirmAction label="Remove step" keepLabel="Keep step" description={`Remove “${item.text}” from the plan?`} onConfirm={() => agent.todos.delete([item.id])} />
 </div>
}
