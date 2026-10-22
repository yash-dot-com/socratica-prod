import { AgentIcon, AgentIconType } from '../../shared/icons/AgentIcon'
import { Badge } from './ui/badge'
import { Button } from './ui/button'

export function PromptTag({ text, icon, onClick }: { text: string; icon: AgentIconType; onClick?: () => void }) {
 const content = <><AgentIcon type={icon} /><span className="truncate">{text}</span></>
 return onClick ? <Button type="button" variant="outline" size="sm" className="prompt-tag h-6 max-w-full gap-1 px-2 text-xs" onClick={onClick} aria-label={`Remove ${text} reference`}>{content}<span className="prompt-tag-remove" aria-hidden="true"><AgentIcon type="cross" /></span></Button>
  : <Badge variant="secondary" className="prompt-tag max-w-full gap-1">{content}</Badge>
}
