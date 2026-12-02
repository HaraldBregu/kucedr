import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import type { ChatLink } from './components/links';
import { Source } from './components/Source';
import { Entry } from './components/Entry';
import { Performance } from './components/Performance';
import type { AgentMessage } from './context';

export function ChatDetails({ links, replies, previews, busy, onPreviews, onOpen }: { readonly links: readonly ChatLink[]; readonly replies: readonly AgentMessage[]; readonly previews: boolean; readonly busy: boolean; readonly onPreviews: () => void; readonly onOpen: (link: ChatLink) => void }): React.JSX.Element {
	const { t } = useTranslation();
	const previewable = links.some((link) => link.kind === 'web' && !link.tool);
	return (
		<Card id="chat-information" aria-label={t(links.length > 0 ? 'chat.sources.title' : 'chat.performance.title')} className="max-h-full min-h-0 gap-0 border border-border py-0 shadow-sm ring-0">
			{replies.length > 0 ? <Performance replies={replies} /> : null}
			{links.length > 0 ? <Collapsible defaultOpen className="flex min-h-0 flex-col">
				<CollapsibleTrigger render={<Button variant="ghost" className="group h-12 w-full shrink-0 justify-between rounded-none px-4 text-sm font-normal text-muted-foreground hover:bg-transparent aria-expanded:bg-transparent" />}>
					{t('chat.sources.title')}
					<ChevronDown className="size-4 transition-transform group-data-open:rotate-180" aria-hidden />
				</CollapsibleTrigger>
				<CollapsibleContent className="no-scrollbar min-h-0 overflow-y-auto">
					{previewable && !previews ? (
						<div className="px-4 pb-2">
							<Button type="button" variant="outline" size="sm" className="w-full" onClick={onPreviews}>
								{t('chat.sources.loadPreviews')}
							</Button>
						</div>
					) : null}
					<ul className="space-y-1 px-2 pb-2">
						{links.map((link) => (
							<li key={link.key}>
								{link.kind === 'web' ? <Source link={link} load={previews && !busy} onOpen={() => onOpen(link)} /> : <Entry link={link} onOpen={() => onOpen(link)} />}
							</li>
						))}
					</ul>
				</CollapsibleContent>
			</Collapsible> : null}
			{replies.length > 0 ? <Performance replies={replies} /> : null}
		</Card>
	);
}
