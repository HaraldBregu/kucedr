import { ArrowUpRight, Globe, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { HomeChatMessage } from './context/state';
import { chatLinks } from './components/links';
import { openExternalUrl } from '@/lib/external-links';
import { ChatSearch } from './Search';
import type { StickToBottomContext } from '@/hooks/use-stick-to-bottom';

export function ChatDetails({ onClose, scroll, messages, search }: {
	readonly onClose: () => void;
	readonly search: { query: string; position?: number };
	readonly scroll: React.RefObject<StickToBottomContext | null>;
	readonly messages: readonly HomeChatMessage[];
}): React.JSX.Element {
	const links = chatLinks(messages);
	return (
		<aside id="chat-information" aria-label="Chat information" className="flex h-full flex-col">
			<Card size="sm" className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-border bg-card shadow-lg ring-0 data-[size=sm]:gap-0">
				<CardHeader className="items-center pb-3">
					<CardTitle>Links</CardTitle>
					<CardAction className="row-span-1 self-center">
						<Button type="button" variant="ghost" size="icon-sm" className="-my-1 -mr-1.5 rounded-full" aria-label="Close chat information" onClick={onClose}><X className="size-4" /></Button>
					</CardAction>
				</CardHeader>
				<ChatSearch key={`${search.query}:${search.position}`} scroll={scroll} active refreshKey={messages} initialQuery={search.query} initialPosition={search.position} />
				<CardContent className="no-scrollbar min-h-0 space-y-2 overflow-y-auto pb-3 pt-1">
					{links.length ? links.map(({ url, label }) => (
						<button key={url} type="button" title={url} className="block w-full rounded-xl text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" onClick={() => void openExternalUrl(url)}>
							<Card size="sm" className="gap-1 px-3 transition-colors hover:bg-muted/50 data-[size=sm]:gap-1">
								<span className="flex items-center gap-2 font-medium">
									<Globe className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
									<span className="min-w-0 flex-1 truncate">{label ?? new URL(url).hostname}</span>
									<ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
								</span>
								<span className="truncate text-xs text-muted-foreground">{url.replace(/^https?:\/\//, '')}</span>
							</Card>
						</button>
					)) : <p className="text-xs text-muted-foreground">No links in this chat yet.</p>}
				</CardContent>
			</Card>
		</aside>
	);
}
