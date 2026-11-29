import { type ReactNode } from 'react'
import { TextShimmer } from '../ui/text-shimmer'

export function ProgressText({ children }: { children: ReactNode }) {
	return <TextShimmer color="var(--foreground)" duration={1.4} repeatDelay={0.35}
		className="text-muted-foreground">{children}</TextShimmer>
}

export function ConversationLoading() {
	return <div className="app-ui chat-panel conversation-loading" role="status">
		<ProgressText>Loading conversation…</ProgressText>
	</div>
}
