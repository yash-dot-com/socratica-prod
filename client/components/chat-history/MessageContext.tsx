import { Cursor01Icon } from '@hugeicons/core-free-icons'
import { useAgent } from '../../agent/TldrawAgentAppProvider'
import { Activity } from '../ai-elements/activity'
import { ContextItemTag } from '../ContextItemTag'
import { SelectionTag } from '../SelectionTag'
import type { ChatHistorySection } from './ChatHistorySection'

export function MessageContext({ prompt }: { prompt: ChatHistorySection['prompt'] }) {
	const { editor } = useAgent()
	const count = prompt.contextItems.length + Number(!!prompt.selectedShapes.length) + (prompt.attachments?.length ?? 0)
	if (!count) return null
	return <Activity icon={Cursor01Icon} title="Attached context" description={String(count)}>
		<div className="prompt-tags">
			{!!prompt.selectedShapes.length && <SelectionTag />}
			{prompt.contextItems.map((item, index) => <ContextItemTag editor={editor} item={item} key={index} />)}
			{prompt.attachments?.map((label, index) => <span className="message-context-label" key={index}>{label}</span>)}
		</div>
	</Activity>
}
