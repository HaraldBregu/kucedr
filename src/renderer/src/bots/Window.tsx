import { useCallback, useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { PanelRight } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { Bot, BotChats } from '@shared/bot';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { WindowControls } from '@/components/app/navigationbar/components/WindowControls';
import { useWindowState } from '@/components/app/navigationbar/hooks/useWindowState';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ChatModeContext, type ChatMode } from '@/contexts/chat-mode';
import { useZoom } from '@/hooks/zoom';
import { cn } from '@/lib/utils';
import { Board } from '@/board/Board';
import { openChat } from '@/chat/open';
import { ChatSessionContext } from '@/contexts/chat-session';
import { Provider } from '@/pages/home/context';
import { SettingsPageShell } from '@/pages/settings/components';
import { Chat } from './Chat';
import { Details } from './Details';
import { List } from './List';
import { IS_MAC } from '@/lib/platform';

// The bots window: every bot on the left, the chat with the chosen one in the middle, a few details of it on the right.
export function Window(): ReactElement {
	const { t } = useTranslation();
	const [open, setOpen] = useState<{ bot: Bot; sessionId: string }>();
	const sessionId = open?.sessionId;
	const [mode, setMode] = useState<ChatMode>('chat');
	const { isMaximized } = useWindowState();
	useZoom();
	const [details, setDetails] = useState(() => localStorage.getItem('bots-window-details') !== '0');
	const saved = (bot: Bot): void => setOpen((current) => (current && current.bot.id === bot.id ? { ...current, bot } : current));
	// The workspace whose board is shown in place of a chat.
	const [board, setBoard] = useState<string>();
	const select = useCallback((bot: Bot, id: string): void => {
		setBoard(undefined);
		setOpen({ bot, sessionId: id });
	}, []);
	const show = useCallback((workspace: string): void => {
		setOpen(undefined);
		setBoard(workspace);
	}, []);
	const loaded = useCallback(
		(list: BotChats[]): void =>
			setOpen((current) => {
				const fresh = current && list.find((item) => item.bot.id === current.bot.id)?.bot;
				return current && fresh ? { ...current, bot: fresh } : undefined;
			}),
		[]
	);
	const toggle = (
		<Tooltip>
			<TooltipTrigger
				render={
					<Button
						type="button"
						variant="ghost"
						size="icon"
						aria-label={t('bots.togglePanel', 'Toggle bot sidebar')}
						aria-controls="bot-details"
						aria-expanded={details}
						className="size-8 shrink-0 rounded-full max-[999px]:hidden"
						style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
						onClick={() => {
							setDetails(!details);
							localStorage.setItem('bots-window-details', details ? '0' : '1');
						}}
					>
						<PanelRight className="size-4" />
					</Button>
				}
			/>
			<TooltipContent side="bottom">{t('bots.togglePanel', 'Toggle bot sidebar')}</TooltipContent>
		</Tooltip>
	);

	useEffect(() => {
		openChat.id = sessionId;
		void window.agent.viewSession(sessionId ?? null).catch(() => undefined);
		if (sessionId) localStorage.setItem('bots-window-chat', sessionId);
	}, [sessionId]);

	return (
		<div className="app-translucent-window app-sidebar-window h-screen overflow-clip text-foreground">
			<div data-slot="split-pane-sidebar" data-state="expanded" className="flex h-full bg-sidebar text-sidebar-foreground">
				<aside
					aria-label={t('bots.title', 'Bots')}
					className="flex w-72 shrink-0 flex-col"
				>
					<List selected={open?.bot.id} board={board} onSelect={select} onBoard={show} onLoaded={loaded} />
				</aside>
				<ChatSessionContext.Provider
					value={{ sessionId: open?.sessionId ?? '', setSessionId: (id) => setOpen((current) => current && { bot: current.bot, sessionId: id }) }}
				>
					<main
						className="flex min-w-0 flex-1 flex-col overflow-clip border-x border-sidebar-border/60 bg-background text-foreground"
					>
						<header data-slot="navigationbar" className={cn('flex h-12 shrink-0 items-center gap-3 border-b border-border/60 pl-4', IS_MAC && 'pr-4')} style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
							{open && (
								<>
									<BotAvatarView avatar={open.bot.avatar} className="size-7 shrink-0" />
									<h1 className="min-w-0 flex-1 truncate text-sm font-medium">{open.bot.name}</h1>
									<div id="terminal-slot" className="contents" />
									{!details && toggle}
								</>
							)}
							{board && <h1 className="min-w-0 flex-1 truncate text-sm font-medium">{t('settings.board.title')}</h1>}
							{/* Windows and Linux have no native buttons on a frameless window. */}
							{!IS_MAC && (
								<div className={cn('h-full', !open && 'ml-auto')}>
									<WindowControls isMaximized={isMaximized} />
								</div>
							)}
						</header>
						{open && (
							<ChatModeContext.Provider value={{ mode, setMode }}>
								<Provider key={open.sessionId}>
									<Chat bot={open.bot} />
								</Provider>
							</ChatModeContext.Provider>
						)}
						{board && (
							<div className="min-h-0 flex-1 overflow-y-auto">
								<SettingsPageShell className="pt-6 sm:pt-6">
									<Board key={board} />
								</SettingsPageShell>
							</div>
						)}
					</main>
					{open && details && (
						<Details bot={open.bot} onSaved={saved} toolbar={toggle} />
					)}
				</ChatSessionContext.Provider>
			</div>
		</div>
	);
}
