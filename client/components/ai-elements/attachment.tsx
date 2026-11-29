import { Cancel01Icon, File01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { type ReactNode } from 'react'
import { Attachment, AttachmentAction, AttachmentActions, AttachmentContent, AttachmentMedia, AttachmentTitle } from '../ui/attachment'

export function ContextAttachment({ name, icon, onRemove }: { name: string; icon?: ReactNode; onRemove?(): void }) {
	return <Attachment size="xs" className="context-attachment" title={name}>
		<AttachmentMedia aria-hidden="true">{icon ?? <HugeiconsIcon icon={File01Icon} strokeWidth={1.7} />}</AttachmentMedia>
		<AttachmentContent><AttachmentTitle>{name}</AttachmentTitle></AttachmentContent>
		{onRemove && <AttachmentActions><AttachmentAction type="button" aria-label={`Remove ${name}`} onClick={onRemove}>
			<HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} />
		</AttachmentAction></AttachmentActions>}
	</Attachment>
}
