import { memo } from 'react'
import { ArrowUpRight01Icon, GlobalIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import Markdown from 'react-markdown'
import { webSourceKey, webSourceUrl, type WebSearchResult, type WebSearchSource } from '../../../shared/types/WebSearch'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '../ui/hover-card'
import { Trace, TraceIcon, TraceLine, TraceTitle } from '../ui/trace'
import { Activity } from './activity'
import { remarkTutorTables } from './remark-tutor-tables'

export function Sources({ result, pending }: { result?: WebSearchResult; pending: boolean }) {
	const sources = result?.status === 'complete' ? result.sources.filter(source => webSourceUrl(source.url)) : []
	if (sources.length) return <Activity icon={GlobalIcon} title={`${sources.length} ${sources.length === 1 ? 'source' : 'sources'}`}>
		<Trace>
			{sources.map(source => {
				const url = new URL(source.url)
				const label = source.title === url.hostname ? url.hostname + url.pathname.replace(/\/$/, '') : source.title
				return <a key={source.url} href={url.href} target="_blank" rel="noreferrer" title={label}>
					<TraceLine>
						<TraceIcon><HugeiconsIcon icon={GlobalIcon} strokeWidth={1.7} /></TraceIcon>
						<TraceTitle>{label}<span className="sr-only"> (opens in a new tab)</span></TraceTitle>
						<TraceIcon><HugeiconsIcon icon={ArrowUpRight01Icon} strokeWidth={1.7} /></TraceIcon>
					</TraceLine>
				</a>
			})}
		</Trace>
	</Activity>

	const status = result?.status
	const title = pending ? 'Searching the web…' : status === 'unavailable' ? 'Web search is unavailable'
		: status === 'failed' ? 'Web search failed' : status === 'complete' ? 'No sources found' : 'Search interrupted'
	return <div role="status"><Activity icon={GlobalIcon} title={title} status={pending ? 'running' : status === 'failed' ? 'error' : undefined} /></div>
}

function InlineCitation({ source }: { source: WebSearchSource }) {
	const url = webSourceUrl(source.url)
	if (!url) return null
	return <HoverCard>
		<HoverCardTrigger delay={120} closeDelay={180} render={<a className="inline-citation" href={url.href} target="_blank" rel="noreferrer"
			aria-label={`Source: ${source.title} (opens in a new tab)`} />}>
			{url.hostname.replace(/^www\./, '')}
		</HoverCardTrigger>
		<HoverCardContent className="app-ui citation-preview" align="start">
			<div className="font-medium">{source.title}</div>
			{source.description && <p className="text-muted-foreground">{source.description}</p>}
			<a href={url.href} target="_blank" rel="noreferrer">{url.hostname}<span className="sr-only"> (opens in a new tab)</span></a>
		</HoverCardContent>
	</HoverCard>
}

export const MessageResponse = memo(function MessageResponse({ children, sources }: { children: string; sources?: WebSearchSource[] }) {
	return <div className="chat-text-body agent-action-description">
		<Markdown remarkPlugins={[remarkTutorTables]} components={{
			table: ({ children }) => <div className="tutor-table-scroll" role="region" aria-label="Table in tutor response" tabIndex={0}>
				<table>{children}</table>
			</div>,
			th: ({ node: _node, ...props }) => <th scope="col" {...props} />,
			a: ({ href, children }) => {
				const url = href && webSourceUrl(href)
				const key = url && webSourceKey(url.href)
				const source = key && sources?.find(item => webSourceKey(item.url) === key)
				return source ? <InlineCitation source={source} /> : url
					? <a href={url.href} target="_blank" rel="noreferrer">{children}</a> : <>{children}</>
			},
		}}>{children}</Markdown>
	</div>
})
