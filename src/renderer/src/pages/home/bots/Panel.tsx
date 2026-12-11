import { useCallback, useEffect, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Clock, LoaderCircle, PanelRight, Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import type { AgentSessionSummary } from '@shared/agent_types';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useChatSession } from '@/contexts/chat-session';
import { BotEdit } from './Edit';
import { describeSchedule } from '../../settings/pages/tasks/schedule';

// The right sidebar of a bot's chat: who the bot is, what it is working on, and what it runs by itself.
export function BotPanel(): ReactElement | null {
	const { t } = useTranslation();
	const { sessionId, setSessionId, setSessionTitle } = useChatSession();
	const [found, setFound] = useState<{ bot: Bot; chats: AgentSessionSummary[] }>();
	const [editing, setEditing] = useState(false);
	const [hidden, setHidden] = useState(() => localStorage.getItem('bot-panel-hidden') === '1');

	const load = useCallback((): void => {
		void window.bots
			.list()
			.then(async (list) => {
				const entries = await Promise.all(list.map(async (bot) => ({ bot, chats: await window.bots.sessions(bot.id) })));
				setFound(entries.find((entry) => entry.chats.some((chat) => chat.id === sessionId)));
			})
			.catch(() => setFound(undefined));
	}, [sessionId]);

	useEffect(() => {
		load();
		return window.agent.onSessionsChanged(load);
	}, [load]);

	if (!found) return null;
	const { bot, chats } = found;
	const running = chats.filter((chat) => chat.runStatus === 'running' || chat.runStatus === 'queued');
	const working = Boolean(bot.status) || running.length > 0;
	const section = (title: string, children: ReactNode): ReactElement => (
		<Collapsible defaultOpen className="group/section">
			<CollapsibleTrigger render={<Button type="button" variant="ghost" size="sm" className="w-full justify-start gap-2 text-muted-foreground hover:bg-transparent aria-expanded:bg-transparent" />}>
				<ChevronDown className="size-4 transition-transform group-data-closed/section:-rotate-90" aria-hidden />
				{title}
			</CollapsibleTrigger>
			<CollapsibleContent>{children}</CollapsibleContent>
		</Collapsible>
	);

	const toggle = (
		<Button
			type="button"
			variant="ghost"
			size="icon"
			aria-label={t('bots.togglePanel', 'Toggle bot sidebar')}
			aria-controls="bot-panel"
			aria-expanded={!hidden}
			title={t('bots.togglePanel', 'Toggle bot sidebar')}
			className="size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-muted aria-expanded:hover:text-foreground max-[999px]:hidden dark:aria-expanded:hover:bg-muted/50"
			style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
			onClick={() => {
				setHidden(!hidden);
				localStorage.setItem('bot-panel-hidden', hidden ? '0' : '1');
			}}
		>
			<PanelRight className="size-4" strokeWidth={1.8} />
		</Button>
	);

	if (hidden) {
		// ponytail: the navigation bar renders before this panel, so the slot exists once the bot has loaded.
		const slot = document.getElementById('bot-panel-slot');
		return slot && createPortal(toggle, slot);
	}

	return (
		<aside id="bot-panel" aria-label={bot.name} className="flex w-72 shrink-0 flex-col border-l border-sidebar-border/60 bg-sidebar text-sidebar-foreground max-[999px]:hidden">
			<header className="flex h-12 shrink-0 items-center justify-end px-3" style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
				{toggle}
			</header>
			<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pb-3">
			<div className="flex min-w-0 items-center gap-2.5">
				<span className="relative shrink-0">
					<BotAvatarView avatar={bot.avatar} className="size-10" />
					{working && <LoaderCircle className="absolute -right-1 -bottom-1 size-3.5 animate-spin rounded-full bg-sidebar text-amber-500" />}
				</span>
				<span className="grid min-w-0 flex-1 gap-0.5">
					<span className="truncate text-sm font-semibold">{bot.name}</span>
					<span className="truncate text-xs text-muted-foreground">{bot.status?.task ?? chats[0]?.title?.trim() ?? t('bots.noChats', 'No chats yet')}</span>
				</span>
				<Button type="button" variant="ghost" size="icon-sm" aria-label={t('bots.edit', 'Edit bot')} onClick={() => setEditing(true)}>
					<Settings />
				</Button>
			</div>
			{running.length > 0 &&
				section(
					t('bots.inProgress', 'In progress'),
					<ul className="grid gap-0.5">
						{running.map((chat) => {
							const title = chat.title?.trim() || t('settings.chatHistory.untitled', 'Untitled');
							return (
								<li key={chat.id}>
									<Button
										type="button"
										variant="ghost"
										size="sm"
										className="w-full justify-start gap-2 font-normal"
										aria-current={chat.id === sessionId ? 'page' : undefined}
										onClick={() => {
											setSessionId(chat.id);
											setSessionTitle?.(title, chat.id);
										}}
									>
										<LoaderCircle className="size-4 shrink-0 animate-spin text-amber-500" aria-hidden />
										<span className="truncate">{title}</span>
									</Button>
								</li>
							);
						})}
					</ul>
				)}
			{bot.goal &&
				section(
					t('bots.automations', 'Automations'),
					<div className="flex min-w-0 items-start gap-2 px-2.5 py-1.5 text-sm" title={bot.goal}>
						<Clock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
						<span className="grid min-w-0 gap-0.5">
							<span className="truncate">{bot.goal}</span>
							<span className="truncate text-xs text-muted-foreground">{bot.schedule ? describeSchedule(bot.schedule, t) : t('bots.onDemand', 'On demand')}</span>
						</span>
					</div>
				)}
			</div>
			<BotEdit
				open={editing}
				bot={bot}
				onOpenChange={(next) => !next && setEditing(false)}
				onSaved={() => {
					setEditing(false);
					load();
				}}
			/>
		</aside>
	);
}
