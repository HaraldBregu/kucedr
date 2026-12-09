import { useState } from 'react';
import { Check, ChevronDown, ListFilter, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import type { ChatLink } from './components/links';
import { Source } from './components/Source';
import { Entry } from './components/Entry';
import { Asset } from './components/Asset';
import { Performance } from './components/Performance';
import type { AgentMessage } from './context';

export function ChatDetails({ links, replies, previews, busy, onPreviews, onOpen }: { readonly links: readonly ChatLink[]; readonly replies: readonly AgentMessage[]; readonly previews: boolean; readonly busy: boolean; readonly onPreviews: () => void; readonly onOpen: (link: ChatLink) => void }): React.JSX.Element {
	const { t } = useTranslation();
	const [query, setQuery] = useState('');
	const [hidden, setHidden] = useState<string[]>([]);
	const previewable = links.some((link) => link.kind === 'web' && !link.tool && link.route !== 'tor' && link.route !== 'proxy');
	const search = query.trim().toLowerCase();
	const shown = links.length > 5 ? links.filter((link) => !hidden.includes(link.kind === 'web' ? 'web' : 'file') && (!search || (link.kind === 'web' ? [link.title, link.site, link.url, link.description] : [link.name, link.path]).some((text) => text?.toLowerCase().includes(search)))) : links;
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
					{links.length > 5 ? (
						<div className="flex items-center gap-0.5 pr-3 pl-2 pb-2">
							<div className="relative min-w-0 flex-1">
								<Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
								<Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('chat.sources.search')} aria-label={t('chat.sources.search')} className="h-8 border-transparent bg-transparent pl-8 shadow-none focus-visible:outline-none! dark:bg-transparent [&::-webkit-search-cancel-button]:hidden" />
							</div>
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<Button type="button" variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={t('chat.sources.filter', 'Filter')}>
										<ListFilter className="size-4" />
									</Button>
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end" className="w-44">
									<DropdownMenuLabel className="text-xs text-muted-foreground">{t('chat.sources.show', 'Show')}</DropdownMenuLabel>
									{[
										['web', t('chat.sources.web', 'Web')],
										['file', t('chat.sources.files', 'Files')],
									].map(([key, label]) => (
										<DropdownMenuItem
											key={key}
											onSelect={(event) => {
												event.preventDefault();
												setHidden((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
											}}
										>
											<span className="flex-1">{label}</span>
											{!hidden.includes(key) && <Check />}
										</DropdownMenuItem>
									))}
								</DropdownMenuContent>
							</DropdownMenu>
						</div>
					) : null}
					<ul className="space-y-1 px-2 pb-2">
						{shown.map((link) => (
							<li key={link.key}>
								{link.kind === 'web' ? <Source link={link} load={previews && !busy} onOpen={() => onOpen(link)} /> : link.kind === 'asset' ? <Asset link={link} onOpen={() => onOpen(link)} /> : <Entry link={link} onOpen={() => onOpen(link)} />}
							</li>
						))}
					</ul>
				</CollapsibleContent>
			</Collapsible> : null}
		</Card>
	);
}
