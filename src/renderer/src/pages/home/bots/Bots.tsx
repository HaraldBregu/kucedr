import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Clock, MoreVertical, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot, BotAvatar } from '@shared/bot';
import type { AgentSessionSummary } from '@shared/agent_types';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useConfirmation } from '@/components/ui/confirmation';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { SidebarGroup, SidebarGroupLabel } from '@/components/ui/sidebar';
import { useChatSession } from '@/contexts/chat-session';
import { playSound } from '@/lib/sounds/play';
import { cn } from '@/lib/utils';
import { SPLIT_ITEM_ACTIVE_CLASS, SPLIT_ITEM_CLASS } from '@/components/app/base/page';
import { savePick } from '../pick/save';
import { transcript } from '../transcript';
import { html } from '@/lib/html';
import { Input } from '@/components/ui/input';
import { BotEdit } from './Edit';
import { ago } from './ago';
import { describeSchedule } from '../../settings/pages/tasks/schedule';

const PREVIEWS: BotAvatar[] = [
	{ from: '#0ea5e9', to: '#6366f1', angle: 135, shadow: 'none', image: 'developer' },
	{ from: '#f97316', to: '#ef4444', angle: 135, shadow: 'none', image: 'researcher' },
	{ from: '#d946ef', to: '#8b5cf6', angle: 135, shadow: 'none', image: 'artist' },
];
const RECENT = 5;
// The Bots section of the home sidebar: a row per bot, each opening to its own chats.
export function Bots(): ReactElement {
	const { t, i18n } = useTranslation();
	const navigate = useNavigate();
	const { confirm, dialog } = useConfirmation();
	const { sessionId, setSessionId, setSessionTitle } = useChatSession();
	const [bots, setBots] = useState<Bot[]>([]);
	const [chats, setChats] = useState<Record<string, AgentSessionSummary[]>>({});
	const [open, setOpen] = useState<string[]>([]);
	const [all, setAll] = useState<string[]>([]);
	const [editing, setEditing] = useState<{ bot?: Bot }>();
	const [error, setError] = useState('');
	const [renaming, setRenaming] = useState<string>();
	const [loaded, setLoaded] = useState(false);
	const [collapsed, setCollapsed] = useState(() => localStorage.getItem('bots-collapsed') === '1');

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
				const entries = await Promise.all(list.map(async (bot) => [bot.id, await window.bots.sessions(bot.id)] as const));
				setChats(Object.fromEntries(entries));
				// The open chat's bot stays open, also after switching workspace and back.
				const owner = entries.find(([, list]) => list.some((chat) => chat.id === sessionId));
				const chat = owner?.[1].find((item) => item.id === sessionId);
				if (!owner || !chat) return;
				setOpen((current) => (current.includes(owner[0]) ? current : [...current, owner[0]]));
				if (chat.title?.trim()) titleRef.current?.(chat.title.trim(), chat.id);
			})
			.catch(() => setError(t('bots.errors.load', 'Bots could not be loaded.')));
	}, [t, sessionId]);

	useEffect(() => {
		load();
		return window.agent.onSessionsChanged(load);
	}, [load, sessionId]);

	const show = (bot: Bot, id: string, title: string): void => {
		setSessionId(id);
		setSessionTitle?.(title, id);
		setOpen((current) => (current.includes(bot.id) ? current : [...current, bot.id]));
		navigate('/home');
		window.dispatchEvent(new Event('kucedr:show-chat'));
	};

	const startChat = (bot: Bot): void => {
		const id = crypto.randomUUID();
		playSound('navigate');
		void window.bots
			.start(bot.id, id)
			.then(() => {
				if (bot.model) savePick(id, bot.model);
				show(bot, id, bot.name);
				window.dispatchEvent(new Event('kucedr:focus-chat-input'));
			})
			.catch(() => setError(t('bots.errors.start', 'The chat could not be started.')));
	};

	// The main chat menu, without what belongs to the main list: pin, categories, workspaces, archive.
	const chatMenu = (chat: AgentSessionSummary, title: string): void => {
		void window.win
			.showContextMenu([
				{ id: 'rename', label: t('common.rename', 'Rename') },
				{ id: 'clear', label: t('settings.chatHistory.clear') },
				{ id: 'open-location', label: t('navigationBar.openLocation', 'Open location') },
				{ id: 'export:md', label: t('settings.chatHistory.exportMarkdown'), enabled: !chat.runStatus },
				{ id: 'export:html', label: t('settings.chatHistory.exportHtml'), enabled: !chat.runStatus },
				{ id: 'export:pdf', label: t('settings.chatHistory.exportPdf'), enabled: !chat.runStatus },
				{ type: 'separator' as const },
				{ id: 'delete', label: t('common.delete', 'Delete') },
			])
			.then((action) => {
				setError('');
				if (action === 'rename') setRenaming(chat.id);
				if (action === 'open-location') void window.agent.openSessionFolder(chat.id);
				if (action?.startsWith('export:')) {
					const format = action.slice(7) as 'md' | 'html' | 'pdf';
					void window.agent
						.getLastMessages(chat.id)
						.then((messages) => {
							const markdown = transcript(title, messages, {
								user: t('settings.chatHistory.exportUser'),
								assistant: t('settings.chatHistory.exportAssistant'),
							});
							return window.app.exportDocument(
								title.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'chat',
								format,
								format === 'md' ? markdown : html(title, markdown, true)
							);
						})
						.catch(() => setError(t('settings.chatHistory.errors.export')));
				}
				if (action === 'clear')
					void confirm({
						title: t('settings.chatHistory.clear', 'Clear chat'),
						description: t('settings.chatHistory.confirmClear', { title }),
						confirmLabel: t('common.clear', 'Clear'),
					}).then((confirmed) => {
						if (!confirmed) return;
						void window.agent
							.clearMessages(chat.id)
							.then(() => window.dispatchEvent(new CustomEvent('kucedr:session-history-cleared', { detail: chat.id })))
							.catch(() => setError(t('settings.chatHistory.errors.clear')));
					});
				if (action === 'delete')
					void confirm({
						title: t('common.delete', 'Delete'),
						description: t('bots.confirmDeleteChat', { title, defaultValue: 'Delete {{title}}?' }),
						confirmLabel: t('common.delete', 'Delete'),
					}).then((confirmed) => {
						if (!confirmed) return;
						void window.agent
							.deleteSession(chat.id)
							.then(() => {
								if (chat.id === sessionId) setSessionId(crypto.randomUUID());
								load();
							})
							.catch(() => setError(t('settings.chatHistory.errors.delete')));
					});
			});
	};

	const remove = (bot: Bot): void => {
		void confirm({
			title: t('bots.delete', 'Delete bot'),
			description: t('bots.confirmDelete', {
				name: bot.name,
				defaultValue: 'Delete {{name}}? Its chats move to your main chat list.',
			}),
			confirmLabel: t('common.delete', 'Delete'),
		}).then((confirmed) => {
			if (!confirmed) return;
			void window.bots
				.remove(bot.id)
				.then(load)
				.catch(() => setError(t('bots.errors.delete', 'The bot could not be deleted.')));
		});
	};

	const edit = (
		<BotEdit
			open={editing !== undefined}
			bot={editing?.bot}
			onOpenChange={(next) => !next && setEditing(undefined)}
			onSaved={(bot, created) => {
				setEditing(undefined);
				load();
				if (created) startChat(bot);
			}}
		/>
	);

	if (!loaded) return <>{edit}</>;

	if (bots.length === 0) {
		// ponytail: the footer renders after this group, so the slot exists once the list has loaded.
		const slot = document.getElementById('sidebar-footer-slot');
		return (
			<>
				{slot &&
					createPortal(
						<div className="grid gap-3 rounded-lg border border-sidebar-border bg-sidebar-accent/30 p-3">
							{error && (
								<p role="alert" className="text-xs text-destructive">
									{error}
								</p>
							)}
							<div className="grid gap-2">
								<span className="flex -space-x-3">
									{PREVIEWS.map((avatar, index) => (
										<BotAvatarView key={index} avatar={avatar} className="size-11 border-2 border-sidebar" />
									))}
								</span>
								<div className="grid gap-0.5">
									<p className="text-sm font-medium text-sidebar-foreground">{t('bots.intro', 'Your AI teammate')}</p>
									<p className="text-xs text-muted-foreground">{t('bots.emptyHint', 'An agent with its own prompt, model and tools')}</p>
								</div>
							</div>
							<Button type="button" size="sm" className="w-full" onClick={() => setEditing({})}>
								<Plus />
								{t('bots.new', 'New bot')}
							</Button>
						</div>,
						slot
					)}
				{edit}
			</>
		);
	}

	return (
		<Collapsible
			open={!collapsed}
			onOpenChange={(next) => {
				setCollapsed(!next);
				localStorage.setItem('bots-collapsed', next ? '0' : '1');
			}}
			className="group/collapsible"
			render={<SidebarGroup />}
		>
			{dialog}
			<div className="group/head relative">
				<CollapsibleTrigger nativeButton={false} render={<SidebarGroupLabel className="text-sidebar-foreground" />}>
					{collapsed ? (
						<span className="flex min-w-0 -space-x-2 overflow-hidden" aria-label={t('bots.title', 'Bots')}>
							{bots.map((bot) => (
								<BotAvatarView key={bot.id} avatar={bot.avatar} className="size-6 shrink-0 border-2 border-sidebar" />
							))}
						</span>
					) : (
						<span className="truncate">{t('bots.title', 'Bots')}</span>
					)}
					<ChevronRight className="ml-auto transition-transform group-data-open/collapsible:rotate-90" />
				</CollapsibleTrigger>
				<Button
					type="button"
					variant="ghost"
					size="icon-xs"
					className="absolute inset-y-0 right-7 my-auto text-muted-foreground"
					aria-label={t('bots.new', 'New bot')}
					onClick={() => setEditing({})}
				>
					<Plus />
				</Button>
			</div>
			{error && (
				<p role="alert" className="px-2.5 pb-1 text-xs text-destructive">
					{error}
				</p>
			)}
			<CollapsibleContent>
			<ul className="flex max-h-60 min-w-0 flex-col gap-1.5 overflow-y-auto">
					{bots.map((bot) => {
						const list = chats[bot.id] ?? [];
						const working = Boolean(bot.status) || list.some((chat) => chat.runStatus === 'running' || chat.runStatus === 'queued');
						const failure = working ? undefined : bot.runs?.[0]?.error;
						const expanded = open.includes(bot.id);
						const shown = all.includes(bot.id) || list.findIndex((chat) => chat.id === sessionId) >= RECENT ? list : list.slice(0, RECENT);
						return (
							<li key={bot.id}>
								<Collapsible
									open={expanded}
									onOpenChange={(next) => setOpen((current) => (next ? [...current, bot.id] : current.filter((id) => id !== bot.id)))}
								>
									<div className="group/item relative flex min-w-0 items-center rounded-lg border border-sidebar-border bg-sidebar-accent/50 transition-colors hover:bg-sidebar-accent">
										<button
											type="button"
											className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
											onClick={() =>
												list[0] ? show(bot, list[0].id, list[0].title?.trim() || t('settings.chatHistory.untitled', 'Untitled')) : startChat(bot)
											}
										>
											<BotAvatarView avatar={bot.avatar} className="size-9 shrink-0" />
											<span className="grid min-w-0 flex-1 gap-0.5">
												<span className="flex items-baseline gap-2">
													<span className="truncate text-sm font-medium text-sidebar-foreground">{bot.name}</span>
													{list[0] && (
														<span className="ml-auto shrink-0 text-xs text-muted-foreground">
															{ago(list[0].lastMessageAtMs ?? list[0].updatedAtMs ?? list[0].createdAtMs, i18n.language)}
														</span>
													)}
												</span>
												{/* What the bot is doing, how its last own run ended, its latest chat, or when it runs next. */}
												{working ? (
													<TextShimmer
														duration={2}
														className="truncate text-xs"
														style={{ '--foreground': 'var(--sidebar-foreground)' } as React.CSSProperties}
													>
														{bot.status?.task ?? t('bots.working', 'Working')}
													</TextShimmer>
												) : failure ? (
													<span className="truncate text-xs text-destructive" title={failure}>
														{t('bots.failedShort', 'Last run failed')}
													</span>
												) : (
													<span className="truncate text-xs text-muted-foreground">
														{list[0]?.title?.trim() || (bot.schedule ? describeSchedule(bot.schedule, t) : t('bots.noChats', 'No chats yet'))}
													</span>
												)}
											</span>
										</button>
										<div className="absolute right-1.5 flex bg-sidebar-accent opacity-0 group-hover/item:opacity-100 focus-within:opacity-100 has-[[aria-haspopup=menu][aria-expanded=true]]:opacity-100 before:pointer-events-none before:absolute before:inset-y-0 before:right-full before:w-6 before:bg-linear-to-l before:from-sidebar-accent before:to-transparent">
										<Button type="button" variant="ghost" size="icon-xs" aria-label={t('navigationBar.newChat', 'New chat')} onClick={() => startChat(bot)}>
											<Plus />
										</Button>
										<DropdownMenu>
											<DropdownMenuTrigger asChild>
												<Button type="button" variant="ghost" size="icon-xs" aria-label={t('bots.actions', { name: bot.name, defaultValue: '{{name}} actions' })}>
													<MoreVertical />
												</Button>
											</DropdownMenuTrigger>
											<DropdownMenuContent align="end">
												{bot.goal && (
													<DropdownMenuItem
														disabled={working}
														onSelect={() =>
															void window.bots
																.run(bot.id)
																.then(load)
																.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
														}
													>
														<Play />
														{t('bots.run', 'Run now')}
													</DropdownMenuItem>
												)}
												<DropdownMenuItem onSelect={() => setEditing({ bot })}>
													<Pencil />
													{t('bots.edit', 'Edit bot')}
												</DropdownMenuItem>
												<DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => remove(bot)}>
													<Trash2 />
													{t('bots.delete', 'Delete bot')}
												</DropdownMenuItem>
											</DropdownMenuContent>
										</DropdownMenu>
										<CollapsibleTrigger
											render={<Button type="button" variant="ghost" size="icon-xs" />}
											aria-label={t('bots.chats', { name: bot.name, defaultValue: '{{name}} chats' })}
										>
											<ChevronRight className={cn('transition-transform', expanded && 'rotate-90')} />
										</CollapsibleTrigger>
										</div>
									</div>
									<CollapsibleContent>
										<ul className="flex min-w-0 flex-col gap-1 pt-1 pl-3">
											{list.length === 0 && <li className="px-2.5 py-1 text-xs text-muted-foreground">{t('bots.noChats', 'No chats yet')}</li>}
											{shown.map((chat) => {
												const title = chat.title?.trim() || t('settings.chatHistory.untitled', 'Untitled');
												const active = chat.id === sessionId;
												const run = bot.runs?.find((item) => item.session === chat.id);
												return (
													<li key={chat.id} className="group/chat relative flex min-w-0 items-center">
														{renaming === chat.id ? (
															<Input
																autoFocus
																maxLength={120}
																defaultValue={title}
																aria-label={t('common.rename', 'Rename')}
																className="h-7 text-sm"
																onKeyDown={(event) => {
																	if (event.key === 'Enter') event.currentTarget.blur();
																	if (event.key === 'Escape') {
																		event.currentTarget.value = title;
																		event.currentTarget.blur();
																	}
																}}
																onBlur={(event) => {
																	const next = event.currentTarget.value.trim();
																	setRenaming(undefined);
																	if (next && next !== title)
																		void window.agent
																			.renameSession(chat.id, next)
																			.then(load)
																			.catch(() => setError(t('settings.chatHistory.errors.rename', 'The chat could not be renamed.')));
																}}
															/>
														) : (
															<button
																type="button"
																aria-current={active ? 'page' : undefined}
																className={cn(SPLIT_ITEM_CLASS, 'h-7 flex-1 text-sidebar-foreground/70 group-hover/chat:bg-sidebar-accent', active && cn(SPLIT_ITEM_ACTIVE_CLASS, 'font-medium text-sidebar-foreground'))}
																onClick={() => show(bot, chat.id, title)}
																onContextMenu={(event) => {
																	event.preventDefault();
																	chatMenu(chat, title);
																}}
															>
																{run && <Clock className={cn('size-3 shrink-0', run.error && 'text-destructive')} aria-label={run.error ?? t('bots.ownRun', 'Own run')} />}
																<span className="truncate">{title}</span>
																<span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground">
																	{ago(chat.lastMessageAtMs ?? chat.updatedAtMs ?? chat.createdAtMs, i18n.language)}
																</span>
															</button>
														)}
														{renaming !== chat.id && (
															<div className="absolute right-1 flex bg-sidebar-accent opacity-0 group-hover/chat:opacity-100 focus-within:opacity-100 before:pointer-events-none before:absolute before:inset-y-0 before:right-full before:w-6 before:bg-linear-to-l before:from-sidebar-accent before:to-transparent">
																<Button type="button" variant="ghost" size="icon-xs" aria-label={t('common.more', 'More')} onClick={() => chatMenu(chat, title)}>
																	<MoreVertical />
																</Button>
															</div>
														)}
													</li>
												);
											})}
											{shown.length < list.length && (
												<li>
													<button
														type="button"
														className={cn(SPLIT_ITEM_CLASS, 'h-7 text-xs text-muted-foreground')}
														onClick={() => setAll((current) => [...current, bot.id])}
													>
														{t('bots.showAll', { count: list.length, defaultValue: 'Show all {{count}}' })}
													</button>
												</li>
											)}
										</ul>
									</CollapsibleContent>
								</Collapsible>
							</li>
						);
					})}
				</ul>
			</CollapsibleContent>
			{edit}
		</Collapsible>
	);
}
