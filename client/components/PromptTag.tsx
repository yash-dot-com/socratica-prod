import { AgentIcon, AgentIconType } from '../../shared/icons/AgentIcon'
import { Badge } from './ui/badge'
import { Button } from './ui/button'

export function PromptTag({ text, icon, onClick }: { text: string; icon: AgentIconType; onClick?: () => void }) {
 const content = <><span className="prompt-tag-icon" aria-hidden="true"><AgentIcon type={icon} /></span><span className="prompt-tag-label">{text}</span></>
 return onClick ? <Button type="button" variant="outline" size="xs" className="prompt-tag" onClick={onClick} aria-label={`Remove ${text} reference`}>{content}<span className="prompt-tag-remove" aria-hidden="true"><AgentIcon type="cross" /></span></Button>
  : <Badge variant="secondary" className="prompt-tag">{content}</Badge>
}
