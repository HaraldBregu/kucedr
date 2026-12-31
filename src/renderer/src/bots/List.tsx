import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { AgentWhiteboard, ChevronRight, Folder, Plus, Search, Settings, X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { Bot, BotChats } from '@shared/bot';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';
import { SidebarFooter, SidebarMenuButton } from '@/components/ui/sidebar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { playSound } from '@/lib/sounds/play';
import { cn } from '@/lib/utils';
import { BotEdit } from '@/pages/home/bots/Edit';
import { BotRow } from '@/pages/home/bots/Row';
import { BotItem } from '@/pages/home/bots/Item';
import { restoreUnsent } from '@/pages/home/bots/restore';
import { newChat } from '@/pages/home/bots/start';
import { active } from '@/spaces/active';
import { useWorkspaces } from './spaces';
import { APP_EVENTS } from '@/lib/events';
import { IS_MAC } from '@/lib/platform';

const COLLAPSED_KEY = 'bots-window-collapsed';

// The workspaces folded away in the list, kept between launches.
const storedCollapsed = (): string[] => {
	try {
		const value: unknown = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]');
		return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
	} catch {
		return [];
	}
};

const newest = ({ chats }: BotChats): BotChats['chats'][number] | undefined => chats.find((chat) => !chat.archived);

const latest = (item: BotChats): number => {
	const chat = newest(item);
	return chat ? (chat.lastMessageAtMs ?? chat.updatedAtMs ?? chat.createdAtMs) : 0;
};

// The bots of every workspace, grouped by workspace, the one talked to last first in each.
export function List({
	selected,
	board,
	onSelect,
	onBoard,
	onLoaded,
}: {
	readonly selected?: string;
	// The workspace whose board is open.
	readonly board?: string;
	readonly onSelect: (bot: Bot, sessionId: string) => void;
	readonly onBoard: (workspace: string) => void;
	readonly onLoaded: (list: BotChats[]) => void;
}): ReactElement {
	const { t } = useTranslation();
	const [items, setItems] = useState<BotChats[]>([]);
	const [query, setQuery] = useState('');
	const searchInput = useRef<HTMLInputElement>(null);
	const [editing, setEditing] = useState(false);
	// The window is not closed for good while a new bot's form is open, so what was written in it stays.
	useEffect(() => {
		if (!editing) return;
		const keep = (event: BeforeUnloadEvent): void => event.preventDefault();
		window.addEventListener('beforeunload', keep);
		return () => window.removeEventListener('beforeunload', keep);
	}, [editing]);
	const workspaces = useWorkspaces();
	// The workspace a new bot goes to.
	const [space, setSpace] = useState(DEFAULT_WORKSPACE);
	const spaceName = (id: string): string => (id === DEFAULT_WORKSPACE ? t('spaces.personal') : (workspaces.find((item) => item.id === id)?.name ?? id));
	const [error, setError] = useState('');
	const [collapsed, setCollapsed] = useState(storedCollapsed);
	const restored = useRef(false);

	useEffect(() => localStorage.setItem(COLLAPSED_KEY, JSON.stringify(collapsed)), [collapsed]);

	const open = useCallback(
		async (item: BotChats, chat?: string): Promise<void> => {
			const previous = active.id;
			try {
				// A bot is talked to in its own workspace, so the window moves there first.
				const workspace = item.bot.workspace ?? DEFAULT_WORKSPACE;
				await window.workspaces.select(workspace);
				active.id = workspace;
				let sessionId = chat ?? newest(item)?.id;
				// The chat the window was closed on: one never sent is in no list, and opens again when something waits in it.
				if (chat && !item.chats.some(({ id }) => id === chat) && !(await restoreUnsent(chat, item.bot.id))) sessionId = newest(item)?.id;
				sessionId ??= await newChat(item.bot);
				localStorage.setItem('bots-window-bot', item.bot.id);
				setError('');
				onSelect(item.bot, sessionId);
			} catch {
				active.id = previous;
				void window.workspaces.select(previous).catch(() => undefined);
				setError(t('bots.errors.start', 'The chat could not be started.'));
			}
		},
		[onSelect, t]
	);

	// A board is its workspace's, so the window moves there first, as for a bot.
	const show = useCallback(
		async (workspace: string): Promise<void> => {
			const previous = active.id;
			try {
				await window.workspaces.select(workspace);
				active.id = workspace;
				setError('');
				onBoard(workspace);
			} catch {
				active.id = previous;
				void window.workspaces.select(previous).catch(() => undefined);
				setError(t('bots.errors.board', 'The board could not be opened.'));
			}
		},
		[onBoard, t]
	);

	const load = useCallback((): void => {
		void window.bots
			.all()
			.then((list) => {
				setItems(list);
				onLoaded(list);
				if (restored.current) return;
				restored.current = true;
				const last = list.find((item) => item.bot.id === localStorage.getItem('bots-window-bot'));
				if (last) void open(last, localStorage.getItem('bots-window-chat') ?? undefined);
			})
			.catch(() => setError(t('bots.errors.load', 'Bots could not be loaded.')));
	}, [open, onLoaded, t]);

	// ponytail: chats of other workspaces send no change event here, so the list also reloads when a run starts and on focus
	useEffect(() => {
		load();
		const offSessions = window.agent.onSessionsChanged(load);
		const offRuns = window.agent.onRunStarted(load);
		window.addEventListener('focus', load);
		return () => {
			offSessions();
			offRuns();
			window.removeEventListener('focus', load);
		};
	}, [load]);

	useEffect(() => {
		const go = (event: Event): void => {
			const item = items.find((entry) => entry.bot.id === (event as CustomEvent<string>).detail);
			if (item) void open(item);
		};
		window.addEventListener(APP_EVENTS.openBot, go);
		const offOpen = window.agent.onOpenSession(({ sessionId }) => {
			const item = items.find((entry) => entry.chats.some((chat) => chat.id === sessionId));
			if (item) void open(item, sessionId);
			else window.win.showRoute('home');
		});
		return () => {
			window.removeEventListener(APP_EVENTS.openBot, go);
			offOpen();
		};
	}, [items, open]);

	const search = query.trim().toLowerCase();
	const shown = items.filter((item) => !search || item.bot.name.toLowerCase().includes(search)).sort((a, b) => latest(b) - latest(a));
	// One group per workspace, in the order of the workspace list.
	const ids = [...new Set([...workspaces.map((item) => item.id), ...shown.map((item) => item.bot.workspace ?? DEFAULT_WORKSPACE)])];
	const groups = ids
		.map((id) => [id, shown.filter((item) => (item.bot.workspace ?? DEFAULT_WORKSPACE) === id)] as const)
		.filter(([, group]) => group.length > 0);

	return (
		<>
			<header
				className={cn('flex h-12 shrink-0 items-center gap-2 pr-2', IS_MAC ? 'pl-20' : 'pl-4')}
				style={{ WebkitAppRegion: 'drag' } as CSSProperties}
			>
				<h1 className="min-w-0 flex-1 truncate text-sm font-semibold">{t('bots.title', 'Bots')}</h1>
				<Tooltip>
					<TooltipTrigger
						render={
							<Button
								type="button"
								variant="ghost"
								size="icon"
								style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
								aria-label={t('bots.new', 'New bot')}
								onClick={() => {
									setSpace(active.id);
									setEditing(true);
								}}
							>
								<Plus className="size-4" />
							</Button>
						}
					/>
					<TooltipContent side="bottom">{t('bots.new', 'New bot')}</TooltipContent>
				</Tooltip>
			</header>
			<div className="px-2 pb-2">
				<InputGroup>
					<InputGroupInput
						ref={searchInput}
						type="search"
						value={query}
						placeholder={t('common.search', 'Search')}
						aria-label={t('common.search', 'Search')}
						className="h-full [&::-webkit-search-cancel-button]:hidden"
						onChange={(event) => setQuery(event.target.value)}
					/>
					<InputGroupAddon>
						<Search aria-hidden="true" />
					</InputGroupAddon>
					{query && (
						<InputGroupAddon align="inline-end">
							<InputGroupButton
								size="icon-xs"
								aria-label={t('common.clear', 'Clear')}
								onClick={() => {
									setQuery('');
									searchInput.current?.focus();
								}}
							>
								<X />
							</InputGroupButton>
						</InputGroupAddon>
					)}
				</InputGroup>
			</div>
			{error && (
				<p role="alert" className="px-4 pb-1 text-xs text-destructive">
					{error}
				</p>
			)}
			<div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
				{groups.map(([workspace, group]) => (
					<Collapsible
						key={workspace}
						// A search shows its matches in every workspace, folded or not.
						open={Boolean(search) || !collapsed.includes(workspace)}
						onOpenChange={(open) => {
							if (search) return;
							setCollapsed((current) => (open ? current.filter((item) => item !== workspace) : [...current, workspace]));
						}}
						render={<section aria-label={spaceName(workspace)} />}
					>
						<CollapsibleTrigger className="group/workspace flex h-7 w-full items-center gap-1 rounded-md px-2 text-left text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring">
							<span className="truncate">{spaceName(workspace)}</span>
							<ChevronRight className="ml-auto size-3.5 shrink-0 transition-transform group-data-[panel-open]/workspace:rotate-90" aria-hidden="true" />
						</CollapsibleTrigger>
						<CollapsibleContent>
							<ul className="flex min-w-0 flex-col gap-0.5">
								{!search && (
									<li>
										<SidebarMenuButton
											type="button"
											isActive={workspace === board}
											aria-current={workspace === board}
											className="gap-2 rounded-lg px-2.5"
											onClick={() => void show(workspace)}
										>
											<span className="flex size-8 shrink-0 items-center justify-center">
												<AgentWhiteboard className="size-4" aria-hidden="true" />
											</span>
											<span className="truncate text-xs font-medium">{t('settings.board.title')}</span>
										</SidebarMenuButton>
									</li>
								)}
								{group.map((item) => (
									<li key={item.bot.id}>
										<BotItem
											bot={item.bot}
											chats={item.chats}
											latest={newest(item)}
											waiting={item.needs}
											active={item.bot.id === selected}
											onClick={() => void open(item)}
										/>
									</li>
								))}
							</ul>
						</CollapsibleContent>
					</Collapsible>
				))}
			</div>
			<SidebarFooter className="shrink-0">
				<SidebarMenuButton
					type="button"
					onClick={() => {
						playSound('navigate');
						window.win.showRoute('settings/general');
					}}
				>
					<Settings className="size-4" />
					{t('settings.title', 'Settings')}
				</SidebarMenuButton>
			</SidebarFooter>
			<BotEdit
				open={editing}
				workspace={workspaces.find((item) => item.id === space)}
				onOpenChange={setEditing}
				top={
					<div className="shrink-0 overflow-hidden rounded-xl bg-muted/50">
						<BotRow icon={Folder} title={t('bots.workspace', 'Workspace')}>
							<Select value={space} onValueChange={(value) => value && setSpace(value)}>
								<SelectTrigger className="w-auto" aria-label={t('bots.workspace', 'Workspace')}>
									<SelectValue>{spaceName(space)}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{workspaces
										.filter((item) => !item.missing)
										.map((item) => (
											<SelectItem key={item.id} value={item.id}>
												{spaceName(item.id)}
											</SelectItem>
										))}
								</SelectContent>
							</Select>
						</BotRow>
					</div>
				}
				onSaved={(bot, created) => {
					setEditing(false);
					if (!created) return load();
					void open({ bot, chats: [] }).finally(load);
				}}
			/>
		</>
	);
}
