import { useCallback, useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { PanelRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot, BotChats } from '@shared/bot';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { WindowControls } from '@/components/app/navigationbar/components/WindowControls';
import { useWindowState } from '@/components/app/navigationbar/hooks/useWindowState';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ChatModeContext, type ChatMode } from '@/contexts/chat-mode';
import { cn } from '@/lib/utils';
import { ChatSessionContext } from '@/contexts/chat-session';
import { Provider } from '@/pages/home/context';
import { Chat } from './Chat';
import { Details } from './Details';
import { List } from './List';
import { IS_MAC, platform } from '@/lib/platform';

// The bots window: every bot on the left, the chat with the chosen one in the middle, a few details of it on the right.
export function Window(): ReactElement {
	const { t } = useTranslation();
	const [open, setOpen] = useState<{ bot: Bot; sessionId: string }>();
	const sessionId = open?.sessionId;
	const [mode, setMode] = useState<ChatMode>('chat');
	const { isMaximized, isFullScreen } = useWindowState();
	const square = isFullScreen || (!IS_MAC && isMaximized);
	const { radius, inset } = {
		mac: { radius: window.app.nativeWindowRadius ?? 26, inset: 8 },
		win: { radius: 12, inset: 6 },
		linux: { radius: 16, inset: 8 },
	}[platform];
	const [details, setDetails] = useState(() => localStorage.getItem('bots-window-details') !== '0');
	const saved = (bot: Bot): void => setOpen((current) => (current && current.bot.id === bot.id ? { ...current, bot } : current));
	const select = useCallback((bot: Bot, id: string): void => setOpen({ bot, sessionId: id }), []);
	const loaded = useCallback(
		(list: BotChats[]): void =>
			setOpen((current) => {
				const fresh = current && list.find((item) => item.bot.id === current.bot.id)?.bot;
				return current && fresh ? { ...current, bot: fresh } : undefined;
			}),
		[]
	);

	useEffect(() => {
		void window.agent.viewSession(sessionId ?? null).catch(() => undefined);
		if (sessionId) localStorage.setItem('bots-window-chat', sessionId);
	}, [sessionId]);

	return (
		<div
			className="app-translucent-window app-sidebar-window h-screen overflow-clip text-foreground"
			style={{
				borderRadius: square ? 0 : IS_MAC ? undefined : radius,
				'--bot-panel-radius': square ? '0px' : `${radius - inset}px`,
			} as CSSProperties}
		>
			{/* The whole window is sidebar surface; the chat and the details sit on it as cards. */}
			<div data-slot="split-pane-sidebar" data-state="expanded" className="flex h-full gap-2 bg-sidebar text-sidebar-foreground" style={{ padding: inset }}>
				<aside
					aria-label={t('bots.title', 'Bots')}
					className="flex w-[17rem] shrink-0 flex-col overflow-clip rounded-[var(--bot-panel-radius)] border border-sidebar-border/60 bg-background/50 shadow-sm"
				>
					<List selected={open?.bot.id} onSelect={select} onLoaded={loaded} />
				</aside>
				<ChatSessionContext.Provider
					value={{ sessionId: open?.sessionId ?? '', setSessionId: (id) => setOpen((current) => current && { bot: current.bot, sessionId: id }) }}
				>
					<main
						className="flex min-w-0 flex-1 flex-col overflow-clip rounded-[var(--bot-panel-radius)] border border-sidebar-border/60 bg-background text-foreground"
					>
						<header data-slot="navigationbar" className={cn('flex h-12 shrink-0 items-center gap-3 border-b border-border/60 pl-4', IS_MAC && 'pr-4')} style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
							{open && (
								<>
									<BotAvatarView avatar={open.bot.avatar} className="size-7 shrink-0" />
									<h1 className="min-w-0 flex-1 truncate text-sm font-medium">{open.bot.name}</h1>
									<div id="terminal-slot" className="contents" />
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
													<PanelRight className="size-4" strokeWidth={1.8} />
												</Button>
											}
										/>
										<TooltipContent side="bottom">{t('bots.togglePanel', 'Toggle bot sidebar')}</TooltipContent>
									</Tooltip>
								</>
							)}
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
									<Chat bot={open.bot} onSaved={saved} />
								</Provider>
							</ChatModeContext.Provider>
						)}
					</main>
					{open && details && (
						<Details bot={open.bot} onSaved={saved} />
					)}
				</ChatSessionContext.Provider>
			</div>
		</div>
	);
}
