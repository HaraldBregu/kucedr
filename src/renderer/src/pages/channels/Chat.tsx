import { useEffect, useState, type ReactElement } from 'react';
import { History } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import type { AgentSessionSummary } from '@/lib/compat';
import { listChats } from '@/pages/home/chats';
import { TaskSession } from '@/pages/tasks/Session';

export function ChannelChat({ channel }: { readonly channel: string }): ReactElement {
	const { t } = useTranslation();
	const [chat, setChat] = useState<AgentSessionSummary | null>();
	useEffect(() => {
		const at = (session: AgentSessionSummary): number => session.lastMessageAtMs ?? session.createdAtMs;
		const load = (): void =>
			void listChats()
				.then((all) => setChat(all.filter((session) => session.channelId === channel).sort((a, b) => at(b) - at(a))[0] ?? null))
				.catch(() => setChat(null));
		load();
		return window.agent.onSessionsChanged(load);
	}, [channel]);

	if (chat === undefined) return <></>;
	if (chat === null)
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
	return <TaskSession key={`${chat.id}:${chat.lastMessageAtMs ?? 0}`} sessionId={chat.id} />;
}
