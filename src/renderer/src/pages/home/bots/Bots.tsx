import { useCallback, useContext, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { Check, ChevronRight, LoaderCircle, Plus, Search, SlidersHorizontal, X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { Bot, BotAvatar } from '@shared/bot';
import type { AgentSessionSummary } from '@shared/agent_types';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible';
import { useConfirmation } from '@/components/ui/confirmation';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { Input } from '@/components/ui/input';
import { SidebarContext, SidebarGroup, SidebarMenuButton } from '@/components/ui/sidebar';
import { useChatSession } from '@/contexts/chat-session';
import { playSound } from '@/lib/sounds/play';
import { useSpaces } from '@/spaces/context';
import { moveDrafts } from '@/spaces/drafts';
import { cn } from '@/lib/utils';
import { BotEdit } from './Edit';
import { BotItem } from './Item';
import { useStartedBot } from './current';
import { running } from './running';
import { newChat } from './start';
import { useFreshChat } from '@/chat/fresh';
import { botPath, isChatPath } from '@/chat/path';
import { APP_EVENTS } from '@/lib/events';

const PREVIEWS: BotAvatar[] = [
	{ from: '#0ea5e9', to: '#6366f1', angle: 135, shadow: 'none', image: 'developer' },
	{ from: '#f97316', to: '#ef4444', angle: 135, shadow: 'none', image: 'researcher' },
	{ from: '#d946ef', to: '#8b5cf6', angle: 135, shadow: 'none', image: 'artist' },
];
// ponytail: a bot row is 46px with a 2px gap; the list height is counted in rows from these
const ROW = 48;
// The Bots section of the home sidebar: a row per bot, each opening its latest chat.
export function Bots({ board }: { readonly board: ReactNode }): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const location = useLocation();
	const { confirm, dialog } = useConfirmation();
	const { sessionId, setSessionTitle } = useChatSession();
	const freshChat = useFreshChat();
	const { current, workspaces } = useSpaces();
	const sidebar = useContext(SidebarContext);
	const [bots, setBots] = useState<Bot[]>([]);
	const [chats, setChats] = useState<Record<string, AgentSessionSummary[]>>({});
	// The first chat of each bot, its background ones too, that waits for the user.
	const [needs, setNeeds] = useState<Record<string, AgentSessionSummary | undefined>>({});
	// When each bot was last written to or wrote, in a chat or in its background work.
	const [recent, setRecent] = useState<Record<string, number>>({});
	// The bot whose chat is open, its background ones too.
	const [owner, setOwner] = useState<string>();
	const started = useStartedBot(sessionId);
	const [editing, setEditing] = useState(false);
	const [copying, setCopying] = useState<Bot>();
	const [error, setError] = useState('');
	const [loaded, setLoaded] = useState(false);
	const [collapsed, setCollapsed] = useState(() => localStorage.getItem('bots-collapsed') === '1');
	const [dismissed, setDismissed] = useState(() => localStorage.getItem('bots-intro-dismissed') === '1');
	// Undefined while the search field is closed.
	const [query, setQuery] = useState<string>();
	const [sort, setSort] = useState(() => localStorage.getItem('bots-sort') ?? 'recent');
	const [height, setHeight] = useState(() => Number(localStorage.getItem('bots-height')) || 3 * ROW - 2);
	// The context hands a new setter on every render; a ref keeps it out of load's dependencies.
	const titleRef = useRef(setSessionTitle);
	useEffect(() => {
		titleRef.current = setSessionTitle;
	});
	const load = useCallback((): void => {
		void window.bots
			.list()
			.then(async (list) => {
				setBots(list);
				setLoaded(true);
				setError('');
				// Only the chats the user has with the bot; its background work shows in the bot's history.
				const sessions = await window.bots.sessions();
				const all = list.map((bot) => [bot.id, sessions.filter((chat) => chat.bot === bot.id)] as const);
				const entries = all.map(([id, items]) => [id, items.filter((chat) => !chat.delegatedBy && !chat.channelId && (!chat.archived || chat.id === sessionId))] as const);
				setChats(Object.fromEntries(entries));
				setOwner(all.find(([, items]) => items.some((chat) => chat.id === sessionId))?.[0]);
				setNeeds(Object.fromEntries(all.map(([id, items]) => [id, items.find((chat) => chat.needs)])));
				setRecent(
					Object.fromEntries(
						all.map(([id, items]) => [id, Math.max(0, ...items.filter((chat) => !chat.archived).map((chat) => chat.lastMessageAtMs ?? chat.updatedAtMs ?? chat.createdAtMs))])
					)
				);
				// The open chat keeps its title, also after switching workspace and back.
				const chat = entries.flatMap(([, list]) => list).find((item) => item.id === sessionId);
				if (chat?.title?.trim()) titleRef.current?.(chat.title.trim(), chat.id);
			})
			.catch(() => setError(t('bots.errors.load', 'Bots could not be loaded.')));
	}, [t, sessionId]);

	useEffect(() => {
		load();
		return window.agent.onSessionsChanged(load);
	}, [load, sessionId]);

	useEffect(() => {
		if (!(location.state as { newBot?: boolean } | null)?.newBot) return;
		setEditing(true);
		navigate(location.pathname, { replace: true, state: null });
	}, [location.state, location.pathname, navigate]);

	useEffect(() => {
		const create = (): void => setEditing(true);
		window.addEventListener(APP_EVENTS.newBot, create);
		return () => window.removeEventListener(APP_EVENTS.newBot, create);
	}, []);

	const show = (bot: Bot, id: string, title: string): void => {
		const path = botPath(bot.id, id);
		setSessionTitle?.(title, id);
		navigate(path, { replace: path === location.pathname });
		window.dispatchEvent(new Event(APP_EVENTS.showChat));
	};

	const startChat = (bot: Bot): void => {
		playSound('navigate');
		void newChat(bot)
			.then((id) => {
				show(bot, id, bot.name);
				window.dispatchEvent(new Event(APP_EVENTS.focusChatInput));
			})
			.catch(() => setError(t('bots.errors.start', 'The chat could not be started.')));
	};

	// A bot that waits for the user opens the chat it waits in.
	const openBot = (bot: Bot): void => {
		const chat = needs[bot.id] ?? chats[bot.id]?.[0];
		if (chat) show(bot, chat.id, chat.title?.trim() || t('settings.chatHistory.untitled', 'Untitled'));
		else startChat(bot);
	};

	useEffect(() => {
		const open = (event: Event): void => {
			const bot = bots.find((item) => item.id === (event as CustomEvent<string>).detail);
			if (bot) openBot(bot);
		};
		window.addEventListener(APP_EVENTS.openBot, open);
		return () => window.removeEventListener(APP_EVENTS.openBot, open);
	});

	const remove = (bot: Bot): void => {
		void confirm({
			title: t('bots.delete', 'Delete bot'),
			description: t('bots.confirmDelete', {
				name: bot.name,
				defaultValue: 'Delete {{name}}? Its chats move to your main chat list.',
			}),
			phrase: bot.name,
			confirmLabel: t('common.delete', 'Delete'),
		}).then((confirmed) => {
			if (!confirmed) return;
			void window.bots
				.remove(bot.id)
				.then(load)
				.catch(() => setError(t('bots.errors.delete', 'The bot could not be deleted.')));
		});
	};

	const menu = (bot: Bot): void => {
		const others = workspaces.filter((workspace) => workspace.id !== current && !workspace.missing);
		const targets = (action: string) =>
			others.map((workspace) => ({
				id: `${action}:${workspace.id}`,
				label: workspace.id === DEFAULT_WORKSPACE ? t('spaces.personal') : workspace.name,
			}));
		void window.win
			.showContextMenu([
				{ id: 'new', label: t('navigationBar.newChat', 'New chat') },
				...(bot.tasks ?? []).map((task) => ({
					id: `run:${task.id}`,
					label: t('bots.runTask', { task: task.text.split('\n')[0].slice(0, 40), defaultValue: 'Run now: {{task}}' }),
				})),
				{ id: 'edit', label: t('bots.edit', 'Edit bot') },
				{ id: 'copy', label: t('bots.copy', 'Copy bot') },
				...(others.length
					? [
							{ type: 'submenu' as const, label: t('bots.moveTo', 'Move to workspace'), items: targets('move') },
							{ type: 'submenu' as const, label: t('bots.copyTo', 'Copy to workspace'), items: targets('copy') },
						]
					: []),
				{ type: 'separator' as const },
				{ id: 'delete', label: t('bots.delete', 'Delete bot') },
			])
			.then((action) => {
				setError('');
				if (action === 'new') startChat(bot);
				if (action?.startsWith('run:'))
					void window.bots
						.run(bot.id, action.slice(4))
						.then(load)
						.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
				if (action === 'edit') {
					localStorage.setItem('bot-panel-hidden', '0');
					const chat = chats[bot.id]?.[0];
					if (chat) show(bot, chat.id, chat.title?.trim() || t('settings.chatHistory.untitled', 'Untitled'));
					else startChat(bot);
					window.dispatchEvent(new Event(APP_EVENTS.botSetup));
				}
				if (action === 'copy') setCopying(bot);
				if (action?.startsWith('move:'))
					void window.agent
						.getSessionSnapshot(sessionId)
						.catch(() => undefined)
						.then(async (open) => {
							if (
								workspaces.find((workspace) => workspace.id === current)?.sealed &&
								!(await window.win.confirmSwitch(t('bots.confirmMoveCase', { name: bot.name }), t('bots.confirmMoveCaseDetail'), t('spaces.confirmMove')))
							)
								return;
							const own = (await window.bots.sessions()).filter((chat) => chat.bot === bot.id).map((chat) => chat.id);
							await window.bots.move(bot.id, action.slice(5));
							moveDrafts(own, current, action.slice(5));
							if (open?.bot?.id === bot.id) freshChat();
							load();
						})
						.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
				if (action?.startsWith('copy:'))
					void window.bots
						.copy(bot.id, action.slice(5))
						.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
				if (action === 'delete') remove(bot);
			});
	};

	useEffect(() => {
		const open = (event: Event): void => {
			const bot = bots.find((item) => item.id === (event as CustomEvent<string>).detail);
			if (bot) menu(bot);
		};
		window.addEventListener(APP_EVENTS.botMenu, open);
		return () => window.removeEventListener(APP_EVENTS.botMenu, open);
	});

	// Second in a fragment in every branch below, so what is typed in it stays when the sidebar folds or the first bot comes.
	const edit = (
		<BotEdit
			open={editing || Boolean(copying)}
			from={copying}
			onOpenChange={(next) => {
				if (next) return;
				setEditing(false);
				setCopying(undefined);
			}}
			onSaved={(bot, created) => {
				setEditing(false);
				setCopying(undefined);
				load();
				if (created) startChat(bot);
			}}
		/>
	);

	if (!loaded)
		return (
			<>
				{error && (
					<p role="alert" className="px-2.5 pb-1 text-xs text-destructive">
						{error}
					</p>
				)}
				{edit}
			</>
		);

	if (bots.length === 0) {
		// ponytail: the footer renders after this group, so the slot exists once the list has loaded.
		const slot = document.getElementById('sidebar-footer-slot');
		return (
			<>
				{slot &&
					!dismissed &&
					createPortal(
						<div className="relative grid gap-2.5 rounded-lg border border-sidebar-border bg-sidebar-accent/30 p-2.5 group-data-[collapsible=icon]:hidden">
							<Button
								type="button"
								variant="ghost"
								size="icon-xs"
								className="absolute top-1.5 right-1.5 text-muted-foreground"
								aria-label={t('common.close', 'Close')}
								onClick={() => {
									setDismissed(true);
									localStorage.setItem('bots-intro-dismissed', '1');
								}}
							>
								<X className="size-4.5" />
							</Button>
							{error && (
								<p role="alert" className="text-xs text-destructive">
									{error}
								</p>
							)}
							<div className="flex items-center gap-2.5 pr-6">
								<span className="flex shrink-0 -space-x-3">
									{PREVIEWS.map((avatar, index) => (
										<BotAvatarView key={index} avatar={avatar} className="size-9 border-2 border-sidebar" />
									))}
								</span>
								<div className="grid min-w-0">
									<p className="truncate text-sm font-medium text-sidebar-foreground">{t('bots.intro', 'Your AI teammate')}</p>
									<p className="line-clamp-2 text-xs text-muted-foreground">{t('bots.emptyHint', 'With its own model and tools')}</p>
								</div>
							</div>
							<Button type="button" size="sm" variant="outline" className="w-full" onClick={() => setEditing(true)}>
								<Plus className="size-4.5" />
								{t('bots.new', 'New bot')}
							</Button>
						</div>,
						slot
					)}
				<Collapsible open={!collapsed} onOpenChange={(open) => { setCollapsed(!open); localStorage.setItem('bots-collapsed', open ? '0' : '1'); }} render={<SidebarGroup />}>
					<SidebarMenuButton type="button" size="lg" tooltip={t('bots.title', 'Bots')} aria-expanded={!collapsed} onClick={() => { setCollapsed(!collapsed); localStorage.setItem('bots-collapsed', collapsed ? '0' : '1'); }}>
						<span className="truncate">{t('bots.title', 'Bots')}</span>
						<ChevronRight className={cn('ml-auto size-4.5 transition-transform', !collapsed && 'rotate-90')} />
					</SidebarMenuButton>
					<CollapsibleContent>{board}</CollapsibleContent>
				</Collapsible>
				{edit}
			</>
		);
	}

	const latest = (bot: Bot): number => recent[bot.id] ?? 0;
	const search = bots.length > 10 ? query?.trim().toLowerCase() : undefined;
	const shown = bots.filter((bot) => !search || bot.name.toLowerCase().includes(search));
	if (sort === 'name') shown.sort((a, b) => a.name.localeCompare(b.name));
	if (sort === 'recent') shown.sort((a, b) => latest(b) - latest(a));
	// More than three bots: the list resizes between three rows and as many as there are bots, six at most.
	const least = 3 * ROW - 2;
	const most = Math.min(6, shown.length) * ROW - 2;
	const visible = Math.min(most, Math.max(least, height));
	const resize = (next: number): void => {
		const clamped = Math.min(most, Math.max(least, next));
		setHeight(clamped);
		localStorage.setItem('bots-height', String(clamped));
	};

	const rows = (height: number): ReactElement => (
			<ul className={cn('flex min-w-0 flex-col gap-0.5 group-data-[collapsible=icon]:gap-1', shown.length > 3 && 'overflow-y-auto')} style={shown.length > 3 ? { maxHeight: height } : undefined}>
					{shown.map((bot) => {
						const list = chats[bot.id] ?? [];
						return (
							<li key={bot.id}>
								<BotItem
									bot={bot}
									chats={list}
									latest={list[0]}
									at={latest(bot) || undefined}
									waiting={needs[bot.id]?.needs}
									active={isChatPath(location.pathname) && (owner ?? started?.id) === bot.id}
									onClick={() => openBot(bot)}
									onContextMenu={(event) => {
										event.preventDefault();
										menu(bot);
									}}
								/>
							</li>
						);
					})}
				</ul>
	);

	if (sidebar?.state === 'collapsed' && !sidebar.isMobile && (bots.length > 3 || (collapsed && bots.length > 1))) {
		// The bot whose chat is open, or else the one used last.
		const front =
			bots.find((bot) => chats[bot.id]?.some((chat) => chat.id === sessionId)) ??
			bots.reduce((last, bot) => (latest(bot) > latest(last) ? bot : last));
		const group = (
			<SidebarGroup className="mt-1">
				{dialog}
				<HoverCard>
					<HoverCardTrigger
						render={<SidebarMenuButton type="button" size="lg" aria-label={t('bots.title', 'Bots')} className="relative group-data-[collapsible=icon]:justify-center" />}
					>
						<BotAvatarView avatar={front.avatar} className="size-5.5 shrink-0" />
						{bots.some((bot) => running(bot, chats[bot.id] ?? []) > 0) && (
							<span className="absolute top-0 right-0 rounded-full bg-background text-amber-500">
								<LoaderCircle className="size-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />
							</span>
						)}
					</HoverCardTrigger>
					<HoverCardContent side="right" align="end" className="w-72 p-1">
						<div className="flex items-center justify-between py-0.5 pr-0.5 pl-2.5">
							<span className="text-xs font-medium text-muted-foreground">{t('bots.title', 'Bots')}</span>
							<Button type="button" variant="ghost" size="icon-xs" className="text-muted-foreground" aria-label={t('bots.new', 'New bot')} onClick={() => setEditing(true)}>
								<Plus className="size-4.5" />
							</Button>
						</div>
						{rows(most)}
						{board}
					</HoverCardContent>
				</HoverCard>
			</SidebarGroup>
		);
		return (
			<>
				{group}
				{edit}
			</>
		);
	}

	// A single bot always shows; there is nothing to fold away.
	const folded = collapsed;
	const group = (
		<Collapsible
			open={!folded}
						onOpenChange={(next) => {
				setCollapsed(!next);
				localStorage.setItem('bots-collapsed', next ? '0' : '1');
			}}
			className="group/collapsible group-data-[collapsible=icon]:mt-1"
			render={<SidebarGroup />}
		>
			{dialog}
			{/* At the top of the section, which sits at the bottom of the sidebar: dragging up shows more bots. */}
			{!folded && shown.length > 3 && (
				<button
					type="button"
					role="separator"
					aria-label={t('bots.resizeList', 'Resize bot list')}
					aria-orientation="horizontal"
					aria-valuemin={least}
					aria-valuemax={most}
					aria-valuenow={visible}
					className="absolute inset-x-0 -top-1 z-10 h-2 cursor-row-resize touch-none outline-none group-data-[collapsible=icon]:hidden after:absolute after:inset-x-2 after:top-1/2 after:h-px after:-translate-y-1/2 hover:after:bg-sidebar-border focus-visible:after:bg-ring"
					onKeyDown={(event) => {
						if (event.key === 'ArrowUp') resize(visible + ROW);
						if (event.key === 'ArrowDown') resize(visible - ROW);
					}}
					onPointerDown={(event) => {
						if (event.button !== 0) return;
						event.preventDefault();
						const startY = event.clientY;
						const start = visible;
						const move = (moved: PointerEvent): void => resize(start - moved.clientY + startY);
						const stop = (): void => {
							window.removeEventListener('pointermove', move);
							window.removeEventListener('pointerup', stop);
							window.removeEventListener('pointercancel', stop);
							document.body.style.cursor = '';
							document.body.style.userSelect = '';
						};
						document.body.style.cursor = 'row-resize';
						document.body.style.userSelect = 'none';
						window.addEventListener('pointermove', move);
						window.addEventListener('pointerup', stop);
						window.addEventListener('pointercancel', stop);
					}}
				/>
			)}
			<div
				className="group/head relative"
				onContextMenu={(event) => {
					event.preventDefault();
					void window.win
						.showContextMenu([
							{ id: 'new', label: t('bots.new', 'New bot') },
							{ id: 'window', label: t('bots.openWindow', 'Open in window') },
							...(bots.length > 1
								? [
										{ type: 'separator' as const },
										...(bots.length > 10 ? [{ id: 'search', label: t('common.search', 'Search') }] : []),
										{ id: 'fold', label: folded ? t('bots.expand', 'Expand') : t('bots.collapse', 'Collapse') },
									]
								: []),
						])
						.then((action) => {
							if (action === 'new') setEditing(true);
							if (action === 'window') window.win.openBots();
							if (action === 'search') {
								setCollapsed(false);
								localStorage.setItem('bots-collapsed', '0');
								setQuery('');
							}
							if (action === 'fold') {
								setCollapsed(!folded);
								localStorage.setItem('bots-collapsed', folded ? '0' : '1');
							}
						});
				}}
			>
				<SidebarMenuButton
					type="button"
					size="lg"
					tooltip={t('bots.title', 'Bots')}
					className={cn('h-9 py-1.5 pl-2.5 text-sm group-data-[collapsible=icon]:justify-center', !folded && 'group-data-[collapsible=icon]:hidden', !folded && bots.length > 10 ? 'pr-30' : 'pr-16')}
					aria-expanded={!folded}
					onClick={() => {
						setCollapsed(!folded);
						localStorage.setItem('bots-collapsed', folded ? '0' : '1');
					}}
				>
					{folded && <BotAvatarView avatar={bots.reduce((last, bot) => (latest(bot) > latest(last) ? bot : last)).avatar} className="size-5.5 shrink-0" />}
					<span className="truncate group-data-[collapsible=icon]:hidden">{t('bots.title', 'Bots')}</span>
					{(
						<ChevronRight
							className={cn('pointer-events-none absolute top-2.5 right-2.5 size-4.5 text-muted-foreground transition-transform group-data-[collapsible=icon]:hidden', !folded && 'rotate-90')}
						/>
					)}
				</SidebarMenuButton>
				<div className={cn('absolute top-1 flex items-center text-muted-foreground group-data-[collapsible=icon]:hidden', bots.length > 1 ? 'right-7' : 'right-1')}>
					{!folded && bots.length > 10 && (
						<>
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								className="hover:bg-sidebar-accent hover:text-sidebar-accent-foreground dark:hover:bg-sidebar-accent"
								aria-label={t('common.search', 'Search')}
								aria-pressed={query !== undefined}
								onClick={() => setQuery(query === undefined ? '' : undefined)}
							>
								<Search className="size-4.5" />
							</Button>
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<Button type="button" variant="ghost" size="icon-sm" className="hover:bg-sidebar-accent hover:text-sidebar-accent-foreground dark:hover:bg-sidebar-accent" aria-label={t('bots.sort', 'Sort')}>
										<SlidersHorizontal className="size-4.5" />
									</Button>
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end" className="w-44">
									{[
										['created', t('bots.sortCreated', 'Date created')],
										['recent', t('bots.sortRecent', 'Latest activity')],
										['name', t('bots.sortName', 'Name')],
									].map(([key, label]) => (
										<DropdownMenuItem
											key={key}
											onSelect={() => {
												setSort(key);
												localStorage.setItem('bots-sort', key);
											}}
										>
											<span className="flex-1">{label}</span>
											{sort === key && <Check />}
										</DropdownMenuItem>
									))}
								</DropdownMenuContent>
							</DropdownMenu>
						</>
					)}
					{!folded && (
						<Button type="button" variant="ghost" size="icon-sm" className="hover:bg-sidebar-accent hover:text-sidebar-accent-foreground dark:hover:bg-sidebar-accent" aria-label={t('bots.new', 'New bot')} onClick={() => setEditing(true)}>
							<Plus className="size-4.5" />
						</Button>
					)}
				</div>
			</div>
			{error && (
				<p role="alert" className="px-2.5 pb-1 text-xs text-destructive">
					{error}
				</p>
			)}
			<CollapsibleContent className="pt-1 group-data-[collapsible=icon]:pt-0">
				{query !== undefined && bots.length > 10 && (
					<div className="relative mb-1 group-data-[collapsible=icon]:hidden">
						<Search className="pointer-events-none absolute top-1/2 left-2.5 z-10 size-4.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
						<Input
							autoFocus
							type="search"
							value={query}
							placeholder={t('common.search', 'Search')}
							aria-label={t('common.search', 'Search')}
							className="h-8 border-transparent bg-transparent pl-8 shadow-none focus-visible:outline-none! dark:bg-transparent [&::-webkit-search-cancel-button]:hidden"
							onChange={(event) => setQuery(event.target.value)}
							onKeyDown={(event) => event.key === 'Escape' && setQuery(undefined)}
						/>
					</div>
				)}
				{rows(visible)}
				{board}
			</CollapsibleContent>
		</Collapsible>
	);
	return (
		<>
			{group}
			{edit}
		</>
	);
}
