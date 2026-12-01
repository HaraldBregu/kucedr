import { ChevronDown, Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { openExternalUrl } from '@/lib/external-links';
import type { ChatLink } from './components/links';

export function ChatDetails({ links }: { readonly links: readonly ChatLink[] }): React.JSX.Element {
	const { t } = useTranslation();
	return (
		<Card id="chat-information" aria-label={t('chat.sources.title')} className="max-h-full min-h-0 gap-0 rounded-2xl border border-border py-0 shadow-sm ring-0">
			<Collapsible defaultOpen className="flex min-h-0 flex-col">
				<CollapsibleTrigger render={<Button variant="ghost" className="group h-12 w-full shrink-0 justify-between rounded-none px-4 text-sm font-normal text-muted-foreground hover:bg-transparent aria-expanded:bg-transparent" />}>
					{t('chat.sources.title')}
					<ChevronDown className="size-4 transition-transform group-data-open:rotate-180" aria-hidden />
				</CollapsibleTrigger>
				<CollapsibleContent className="no-scrollbar min-h-0 overflow-y-auto">
					<ul className="space-y-1 px-2 pb-2">
						{links.map(({ url, site, title, description }) => (
							<li key={url}>
								<button type="button" title={url} className="flex w-full gap-3 rounded-xl px-2 py-2.5 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50" onClick={() => void openExternalUrl(url)}>
									<span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"><Globe className="size-3.5" aria-hidden /></span>
									<span className="min-w-0 flex-1">
										<span className="block truncate text-xs text-muted-foreground">{site}</span>
										<span className="line-clamp-2 text-sm text-foreground">{title}</span>
										{description ? <span className="line-clamp-3 text-sm text-muted-foreground">{description}</span> : null}
									</span>
								</button>
							</li>
						))}
					</ul>
				</CollapsibleContent>
			</Collapsible>
		</Card>
	);
}
