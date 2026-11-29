import { AgentIcon, type AgentIconType } from '../../shared/icons/AgentIcon'
import { ContextAttachment } from './ai-elements/attachment'

export function PromptTag({ text, icon, onClick }: { text: string; icon: AgentIconType; onClick?: () => void }) {
	return <ContextAttachment name={text} icon={<AgentIcon type={icon} />} onRemove={onClick} />
}
