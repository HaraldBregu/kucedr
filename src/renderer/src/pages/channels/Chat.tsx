import { useEffect, useState, type ReactElement } from 'react';
import { ChevronDown, History } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import type { AgentSessionSummary } from '@/lib/compat';
import { APP_EVENTS } from '@/lib/events';
import { listChats } from '@/pages/home/chats';
import { TaskSession } from '@/pages/tasks/Session';

// The channel's newest chat open, the older ones (/new ended them) folded below it, newest first.
export function ChannelChat({ channel }: { readonly channel: string }): ReactElement {
	const { t } = useTranslation();
	const [chats, setChats] = useState<AgentSessionSummary[]>();
	useEffect(() => {
		const at = (session: AgentSessionSummary): number => session.lastMessageAtMs ?? session.createdAtMs;
		const load = (): void =>
			void listChats()
				.then((all) => setChats(all.filter((session) => session.channelId === channel).sort((a, b) => at(b) - at(a))))
				.catch(() => setChats([]));
		load();
		return window.agent.onSessionsChanged(load);
	}, [channel]);
	const shown = chats?.[0]?.id;
	useEffect(() => {
		if (!shown) return;
		const tell = (detail: string | null): void => void window.dispatchEvent(new CustomEvent(APP_EVENTS.channelChat, { detail }));
		tell(shown);
		return () => tell(null);
	}, [shown]);

	if (chats === undefined) return <></>;
	const [chat, ...older] = chats;
	if (!chat)
		return (
			<Empty className="py-10">
				<EmptyHeader>
					<EmptyMedia variant="icon">
						<History />
					</EmptyMedia>
					<EmptyTitle>{t('settings.channels.historyEmpty')}</EmptyTitle>
					<EmptyDescription>{t('settings.channels.historyEmptyDescription')}</EmptyDescription>
				</EmptyHeader>
			</Empty>
		);
	return (
		<>
			<div className="flex min-h-64 flex-1 flex-col">
				<TaskSession key={`${chat.id}:${chat.lastMessageAtMs ?? 0}`} sessionId={chat.id} />
			</div>
			{older.map((session) => (
				<Collapsible key={session.id} className="flex min-h-0 shrink-0 flex-col data-open:min-h-64 data-open:flex-1">
					<CollapsibleTrigger className="group/chat flex min-h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-left text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
						<ChevronDown className="size-3.5 -rotate-90 transition-transform group-data-[panel-open]/chat:rotate-0" aria-hidden="true" />
						{new Date(session.createdAtMs).toLocaleString()}
					</CollapsibleTrigger>
					<CollapsibleContent className="flex min-h-0 flex-1 flex-col data-open:animate-none data-closed:animate-none">
						<TaskSession sessionId={session.id} />
					</CollapsibleContent>
				</Collapsible>
			))}
		</>
	);
}
