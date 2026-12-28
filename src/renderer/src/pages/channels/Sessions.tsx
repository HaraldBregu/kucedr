import { useEffect, useState, type ReactElement } from 'react';
import { ChevronRight, History } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import type { AgentSessionSummary } from '@/lib/compat';
import { BotRow } from '@/pages/home/bots/Row';
import { listChats } from '@/pages/home/chats';

export function ChannelSessions({ channel, onOpen }: { readonly channel: string; readonly onOpen: (sessionId: string) => void }): ReactElement {
	const { t } = useTranslation();
	const [sessions, setSessions] = useState<AgentSessionSummary[]>([]);
	useEffect(() => {
		const at = (session: AgentSessionSummary): number => session.lastMessageAtMs ?? session.createdAtMs;
		const load = (): void =>
			void listChats()
				.then((all) => setSessions(all.filter((session) => session.channelId === channel).sort((a, b) => at(b) - at(a))))
				.catch(() => setSessions([]));
		load();
		return window.agent.onSessionsChanged(load);
	}, [channel]);

	if (sessions.length === 0)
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
			{sessions.map((session) => (
				<BotRow
					key={session.id}
					title={<span className="line-clamp-1">{session.title}</span>}
					hint={new Date(session.lastMessageAtMs ?? session.createdAtMs).toLocaleString()}
					onClick={() => onOpen(session.id)}
				>
					<ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
				</BotRow>
			))}
		</>
	);
}
