import { useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import { ChatSessionContext } from '@/contexts/chat-session';
import { Provider } from '@/pages/home/context';
import { Chat } from './Chat';
import { List } from './List';

// The bots window: every bot on the left, the chat with the chosen one on the right.
export function Window(): ReactElement {
	const { t } = useTranslation();
	const [open, setOpen] = useState<{ bot: Bot; sessionId: string }>();
	const sessionId = open?.sessionId;

	useEffect(() => {
		void window.agent.viewSession(sessionId ?? null).catch(() => undefined);
	}, [sessionId]);

	return (
		<div className="app-translucent-window app-sidebar-window flex h-screen overflow-hidden text-foreground">
			<aside
				data-slot="split-pane-sidebar"
				data-state="expanded"
				aria-label={t('bots.title', 'Bots')}
				className="flex w-72 shrink-0 flex-col border-r border-sidebar-border/60 bg-sidebar text-sidebar-foreground"
			>
				<List selected={open?.bot.id} onSelect={(bot, id) => setOpen({ bot, sessionId: id })} />
			</aside>
			<main className="flex min-w-0 flex-1 flex-col bg-background">
				{open ? (
					<ChatSessionContext.Provider
						key={open.sessionId}
						value={{ sessionId: open.sessionId, setSessionId: (id) => setOpen({ bot: open.bot, sessionId: id }) }}
					>
						<Provider>
							<Chat bot={open.bot} />
						</Provider>
					</ChatSessionContext.Provider>
				) : (
					<div className="h-full" style={{ WebkitAppRegion: 'drag' } as CSSProperties} />
				)}
			</main>
		</div>
	);
}
