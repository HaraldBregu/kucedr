import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { ChevronRight, Folder, LoaderCircle, Pause, Plus, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot, BotChats } from '@shared/bot';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { BotEdit } from '@/pages/home/bots/Edit';
import { BotRow } from '@/pages/home/bots/Row';
import { ago } from '@/pages/home/bots/ago';
import { running } from '@/pages/home/bots/running';
import { newChat } from '@/pages/home/bots/start';
import { readDraftAttachments } from '@/pages/home/attachments/read';
import { readDraft } from '@/pages/home/draft/read';
import { describeSchedule } from '@/pages/settings/pages/tasks/schedule';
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
	onSelect,
	onLoaded,
}: {
	readonly selected?: string;
	readonly onSelect: (bot: Bot, sessionId: string) => void;
	readonly onLoaded: (list: BotChats[]) => void;
}): ReactElement {
	const { t, i18n } = useTranslation();
	const [items, setItems] = useState<BotChats[]>([]);
	const [query, setQuery] = useState('');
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
				if (chat && !item.chats.some(({ id }) => id === chat)) {
					if (readDraft(chat) || readDraftAttachments(chat).length > 0) await window.bots.start(item.bot.id, chat);
					else sessionId = newest(item)?.id;
				}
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
				className={cn('flex shrink-0 items-center gap-2 px-2 pb-2', IS_MAC ? 'pt-10' : 'pt-2')}
				style={{ WebkitAppRegion: 'drag' } as CSSProperties}
			>
				<div className="relative min-w-0 flex-1" style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}>
					<Search className="pointer-events-none absolute top-1/2 left-2.5 z-10 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
					<Input
						type="search"
						value={query}
						placeholder={t('common.search', 'Search')}
						aria-label={t('common.search', 'Search')}
						className="h-9 rounded-full border-transparent bg-sidebar-accent pl-8 focus-visible:ring-2 focus-visible:ring-sidebar-ring [&::-webkit-search-cancel-button]:hidden"
						onChange={(event) => setQuery(event.target.value)}
					/>
				</div>
				<Tooltip>
					<TooltipTrigger
						render={
							<Button
								type="button"
								size="icon"
								className="h-9 w-16 shrink-0 rounded-full bg-blue-600 text-white hover:bg-blue-700"
								style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
								aria-label={t('bots.new', 'New bot')}
								onClick={() => {
									setSpace(active.id);
									setEditing(true);
								}}
							>
								<Plus className="size-5" strokeWidth={1.8} />
							</Button>
						}
					/>
					<TooltipContent side="bottom">{t('bots.new', 'New bot')}</TooltipContent>
				</Tooltip>
			</header>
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
						<ul className="flex flex-col gap-1">
						{group.map((item) => {
							const { bot, chats } = item;
							const count = running(bot, chats);
							const working = count > 0;
							const failure = working ? undefined : bot.runs?.[0]?.error;
							const scheduled = bot.tasks?.flatMap((task) => (task.trigger?.kind === 'schedule' ? [task.trigger.cron] : []))[0];
							return (
								<li key={bot.id}>
									<button
										type="button"
										aria-current={bot.id === selected}
										className={cn(
											'flex w-full min-w-0 items-center gap-3 rounded-xl px-2 py-1.5 text-left outline-none transition-colors hover:bg-sidebar-accent/60 focus-visible:ring-2 focus-visible:ring-sidebar-ring',
											bot.id === selected && 'bg-sidebar-accent hover:bg-sidebar-accent'
										)}
										onClick={() => void open(item)}
									>
										<BotAvatarView avatar={bot.avatar} className="size-9 shrink-0" />
										<span className="grid min-w-0 flex-1 gap-0.5">
											<span className="flex min-w-0 items-baseline gap-2">
												<span className="truncate text-sm font-medium">{bot.name}</span>
												{newest(item) && <span className="ml-auto shrink-0 text-xs text-muted-foreground">{ago(latest(item), i18n.language)}</span>}
											</span>
											{working ? (
												<TextShimmer duration={2} className="truncate text-sm" style={{ '--foreground': 'var(--sidebar-foreground)' } as CSSProperties}>
													{bot.status?.task ?? t('bots.working', 'Working')}
												</TextShimmer>
											) : bot.paused ? (
												<span className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
													<Pause className="size-3 shrink-0 fill-current" aria-hidden="true" />
													<span className="truncate">{t('bots.paused', 'Paused')}</span>
												</span>
											) : failure ? (
												<span className="truncate text-sm text-destructive" title={failure}>
													{t('bots.failedShort', 'Last run failed')}
												</span>
											) : (
												<span className="truncate text-sm text-muted-foreground">
													{bot.detail?.trim() || newest(item)?.title?.trim() || (scheduled ? describeSchedule(scheduled, t) : t('bots.noChats', 'No chats yet'))}
												</span>
											)}
										</span>
										{working && (
											<span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-amber-500" title={t('bots.sessionsRunning', '{{count}} sessions running', { count })}>
												{count}
												<LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
											</span>
										)}
									</button>
								</li>
							);
						})}
						</ul>
						</CollapsibleContent>
					</Collapsible>
				))}
			</div>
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
