import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Menu, Plus, Radio } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { NavigationBarContainer } from './NavigationBarContainer';
import { NavigationBarLeftContainer } from './NavigationBarLeftContainer';
import { Button } from '@/components/ui/button';
import { usePageContext } from '@/components/app/base/page/hooks/use-page-context';
import { NavigationBarProvider } from './context/NavigationBarContext';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DEFAULT_CHAT_SESSION_ID, useChatSession } from '@/contexts/chat-session';
import type { AgentSessionSummary } from '@/lib/compat';
import { revealSelection } from '@/lib/selection';
import { playSound } from '@/lib/sounds/play';
import { cn } from '@/lib/utils';
// import { NavigationButtons } from './components/NavigationButtons';
import { WindowControls } from './components/WindowControls';
import { useWindowState } from './hooks/useWindowState';
import { ActivityButton } from './ActivityButton';
import { PrivacyButton } from './PrivacyButton';
import { isChatPath } from '@/chat/path';
import { APP_EVENTS } from '@/lib/events';
import { IS_MAC } from '@/lib/platform';

// Synchronous platform check — no hooks, no async, no state.
// macOS uses native traffic-light buttons; every other OS needs custom controls.
const actionGroupClassName = 'flex h-full items-center gap-1';

export interface NavigationBarProps {
	/** Optional class applied to the navigation bar container */
	className?: string;
	startContent?: ReactNode;
	contextContent?: ReactNode;
	/** Custom content rendered on the right before window controls */
	rightContent?: ReactNode;
	/** Sidebar toggles, rendered last, after the activity bell */
	endContent?: ReactNode;
	/** Shows the Workspace entry on app routes with a sidebar */
	showWorkspace?: boolean;
	/** Replaces "Chat" before the chat title, such as the name of the bot the chat belongs to */
	title?: string;
	/** Names what fills the home page in the chat's place, shown alone in place of the chat's crumbs */
	page?: string;
}

export const NavigationBar = React.memo(function NavigationBar({
	className,
	startContent,
	contextContent,
	rightContent,
	endContent,
	showWorkspace,
	title,
	page,
}: NavigationBarProps) {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const location = useLocation();
	const { isFullScreen, isMaximized } = useWindowState();
	const { sessionId, sessionTitle, setSessionId, setSessionTitle } = useChatSession();
	const { state, isMobile } = usePageContext();
	const sidebarExpanded = showWorkspace && !isMobile && state.sidebarOpen;
	const [chatSessions, setChatSessions] = useState<AgentSessionSummary[]>([]);
	const [chatSessionsLoading, setChatSessionsLoading] = useState(false);
	const [chatSessionsLoadError, setChatSessionsLoadError] = useState(false);
	const chatSessionsRef = useRef<HTMLDivElement>(null);

	const isHome = isChatPath(location.pathname);
	const isHomeRoute = isHome;
	const isWorkspace = location.pathname === '/workspace';
	const isLibrary = location.pathname === '/library';
	const isTasks = location.pathname.startsWith('/tasks') || location.pathname.startsWith('/channels');
	const isCode = location.pathname === '/code' || location.pathname.startsWith('/code/');
	const isOnboarding = ['/start', '/auth', '/setup', '/config'].includes(location.pathname);
	const isSettings = location.pathname.startsWith('/settings');
	const chatButtonLabel = t('navigationBar.chat', 'Chat');
	const homeLabel = title || t('navigationBar.chat', 'Chat');
	const chatHistoryLabel = t('settings.chatHistory.title');
	const newChatLabel = t('navigationBar.newChat', 'New chat');
	const activeChatSessionId = sessionId === DEFAULT_CHAT_SESSION_ID ? chatSessions[0]?.id : sessionId;
	useEffect(() => {
		if (!chatSessionsLoading && chatSessionsRef.current) revealSelection(chatSessionsRef.current);
	}, [activeChatSessionId, chatSessions, chatSessionsLoading]);
	const chatHistoryDropdown = (trigger: ReactNode, align: "start" | "end" = "end") => (
				<DropdownMenu
					onOpenChange={(open) => {
						if (!open) return;
						setChatSessionsLoading(true);
						setChatSessionsLoadError(false);
						void window.agent.listSessions().then(
							(sessions) => setChatSessions(sessions.filter((session) => !session.archived && !session.channel)),
							() => setChatSessionsLoadError(true)
						).finally(() => setChatSessionsLoading(false));
					}}
				>
					<DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
					<DropdownMenuContent align={align} side="bottom" className="w-72 overflow-hidden">
						<div className="flex items-center justify-between gap-2 px-2 py-1.5">
							<DropdownMenuLabel className="p-0">{chatHistoryLabel}</DropdownMenuLabel>
							<DropdownMenuItem
								className="gap-1 px-2 py-1 text-xs"
								onSelect={() => {
									playSound('navigate');
									const newSessionId = crypto.randomUUID();
									setSessionId(newSessionId);
									setSessionTitle?.(newChatLabel, newSessionId);
									navigate('/home');
									window.requestAnimationFrame(() =>
										window.dispatchEvent(new Event(APP_EVENTS.focusChatInput))
									);
								}}
							>
								<Plus className="size-3" />
								{t('navigationBar.new', 'New')}
							</DropdownMenuItem>
						</div>
						<DropdownMenuSeparator />
						<div ref={chatSessionsRef} className="max-h-56 overflow-y-auto">
							{chatSessionsLoading ? (
								<div className="px-2 py-3 text-sm text-muted-foreground">
									{t('settings.chatHistory.loading')}
								</div>
							) : chatSessionsLoadError ? (
								<div className="px-2 py-3 text-sm text-muted-foreground">
									{t('settings.chatHistory.errors.load')}
								</div>
							) : chatSessions.length === 0 ? (
								<div className="px-2 py-3 text-sm text-muted-foreground">
									{t('settings.chatHistory.empty')}
								</div>
							) : chatSessions.map((session) => {
								const title = session.title.trim() || t('settings.chatHistory.untitled');
								const isActiveSession = session.id === activeChatSessionId;
								return (
									<DropdownMenuItem
										key={session.id}
										aria-current={isActiveSession ? 'page' : undefined}
										className={isActiveSession ? 'bg-accent text-accent-foreground' : undefined}
										onSelect={() => {
											setSessionId(session.id);
											setSessionTitle?.(title, session.id);
											navigate('/home');
											window.requestAnimationFrame(() =>
												window.dispatchEvent(new Event(APP_EVENTS.focusChatInput))
											);
										}}
									>
										<span className="truncate">{title}</span>
									</DropdownMenuItem>
								);
							})}
						</div>
					</DropdownMenuContent>
				</DropdownMenu>
	);
	return (
		<NavigationBarProvider value={{ isMac: IS_MAC, isFullScreen }}>
			<NavigationBarContainer
				className={className}
			>
				{/* ── Left: platform menu + nav buttons ── */}
				<NavigationBarLeftContainer
					isMac={IS_MAC && !sidebarExpanded}
					isFullScreen={isFullScreen}
					className={cn(
						'min-w-0 shrink transition-[width] duration-200 motion-reduce:transition-none',
						IS_MAC && !isFullScreen && showWorkspace && !isMobile && !state.sidebarOpen && 'ml-8'
					)}
				>
					<div
						data-slot="navigationbar-sidebar-actions"
						className={`${actionGroupClassName} shrink-0 overflow-hidden`}
					>
						{!IS_MAC && (
							<Tooltip>
								<TooltipTrigger render={
									<Button
										type="button"
										variant="ghost"
										size="icon"
										aria-label={t('navigationBar.applicationMenu')}
										onClick={() => window.win?.popupMenu()}
										className="ml-2 rounded-full dark:hover:bg-accent"
									>
										<Menu className="size-4" />
									</Button>
								} />
								<TooltipContent side="bottom">{t('navigationBar.applicationMenu')}</TooltipContent>
							</Tooltip>
						)}
						{startContent}
					</div>
					{!isHomeRoute && !isWorkspace && !isLibrary && !isTasks && !isOnboarding && !isSettings && !isCode && (
						<Tooltip>
							<TooltipTrigger render={
								<Button
									type="button"
									aria-label={chatButtonLabel}
									variant="default"
									size="xs"
									className="rounded-full"
									onClick={() => navigate('/home')}
								>
									{chatButtonLabel}
								</Button>
							} />
							<TooltipContent side="bottom">{chatButtonLabel}</TooltipContent>
						</Tooltip>
					)}

					{showWorkspace && (
						<div data-slot="navigationbar-context" className="flex min-w-0 items-center gap-3 px-3 text-sm">
							{page && isHome ? (
								<span className="truncate font-medium">{page}</span>
							) : (
								<>
									{!(isWorkspace && (isMobile ? state.sidebarOpenMobile : state.sidebarOpen)) && (isHome && !(isMobile ? state.sidebarOpenMobile : state.sidebarOpen) ? chatHistoryDropdown(<button type="button" className="inline-flex shrink-0 items-center gap-1 font-medium text-muted-foreground" aria-label={chatHistoryLabel}>{homeLabel}<ChevronDown className="size-3.5" /></button>, "start") : isWorkspace || isLibrary || isTasks || location.pathname.startsWith('/settings') ? null : <span className="shrink-0 font-medium text-muted-foreground">{isHome ? homeLabel : t('settings.title')}</span>)}
									{contextContent}
									{isHome && <><span aria-hidden="true" className="text-muted-foreground/50">/</span><span className="truncate font-medium">{sessionTitle || newChatLabel}</span></>}
								</>
							)}
						</div>
					)}
				</NavigationBarLeftContainer>

				<div className="flex-1" />

				{/* ── Right actions ── */}
				<div
					className={`z-10 mr-3 ${actionGroupClassName}`}
				>
					{!isTasks && !page && <PrivacyButton />}
					{rightContent && (
						<div className="flex h-full items-center">
							{rightContent}
						</div>
					)}
					{!isTasks && page && <PrivacyButton />}
					<Tooltip>
						<TooltipTrigger render={
							<Button type="button" variant="ghost" size="icon" className="size-8 rounded-full" aria-label={t('settings.channels.title')} onClick={() => { playSound('navigate'); window.win.openChannels(); }}>
								<Radio />
							</Button>
						} />
						<TooltipContent side="bottom">{t('settings.channels.title')}</TooltipContent>
					</Tooltip>
					<ActivityButton />
					{endContent}
				</div>

				{!IS_MAC && <WindowControls isMaximized={isMaximized} />}
			</NavigationBarContainer>
		</NavigationBarProvider>
	);
});
NavigationBar.displayName = 'NavigationBar';
