import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import type { ChatLink } from './components/links';
import { Source } from './components/Source';

export function ChatDetails({ links, onOpen }: { readonly links: readonly ChatLink[]; readonly onOpen: (url: string) => void }): React.JSX.Element {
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
						{links.map((link) => (
							<li key={link.url}>
								<Source link={link} onOpen={onOpen} />
							</li>
						))}
					</ul>
				</CollapsibleContent>
			</Collapsible>
		</Card>
	);
}
