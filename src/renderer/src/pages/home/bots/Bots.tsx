import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, LoaderCircle, MoreVertical, Pencil, Play, Plus, Trash2 } from 'lucide-react';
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
import { savePick } from '../pick/save';
import { BotEdit } from './Edit';
import { ago } from './ago';
import { describeSchedule } from '../../settings/pages/tasks/schedule';

const PREVIEWS: BotAvatar[] = [
	{ from: '#0ea5e9', to: '#6366f1', angle: 135, shadow: 'none', image: 'developer' },
	{ from: '#f97316', to: '#ef4444', angle: 135, shadow: 'none', image: 'researcher' },
	{ from: '#d946ef', to: '#8b5cf6', angle: 135, shadow: 'none', image: 'artist' },
];
// The Bots section of the home sidebar: a row per bot, each opening its latest chat.
export function Bots(): ReactElement {
	const { t, i18n } = useTranslation();
	const navigate = useNavigate();
	const { confirm, dialog } = useConfirmation();
	const { sessionId, setSessionId, setSessionTitle } = useChatSession();
	const [bots, setBots] = useState<Bot[]>([]);
	const [chats, setChats] = useState<Record<string, AgentSessionSummary[]>>({});
	const [editing, setEditing] = useState<{ bot?: Bot }>();
	const [error, setError] = useState('');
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

	const show = (id: string, title: string): void => {
		setSessionId(id);
		setSessionTitle?.(title, id);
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
				show(id, bot.name);
				window.dispatchEvent(new Event('kucedr:focus-chat-input'));
			})
			.catch(() => setError(t('bots.errors.start', 'The chat could not be started.')));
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
			<ul className="flex max-h-60 min-w-0 flex-col gap-0.5 overflow-y-auto">
					{bots.map((bot) => {
						const list = chats[bot.id] ?? [];
						const working = Boolean(bot.status) || list.some((chat) => chat.runStatus === 'running' || chat.runStatus === 'queued');
						const failure = working ? undefined : bot.runs?.[0]?.error;
						return (
							<li key={bot.id}>
								<div
									className={cn(
										'group/item relative flex min-w-0 items-center rounded-lg transition-colors hover:bg-sidebar-accent',
										list.some((chat) => chat.id === sessionId) && 'bg-sidebar-accent'
									)}
								>
									<button
										type="button"
										className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
										onClick={() =>
											list[0] ? show(list[0].id, list[0].title?.trim() || t('settings.chatHistory.untitled', 'Untitled')) : startChat(bot)
										}
									>
										<BotAvatarView avatar={bot.avatar} className="size-10 shrink-0" />
										<span className="grid min-w-0 flex-1 gap-0.5">
											<span className="flex items-baseline gap-2">
												<span className="truncate text-sm text-muted-foreground">{bot.name}</span>
												{list[0] && (
													<span className="ml-auto shrink-0 text-xs text-sidebar-foreground">
														{ago(list[0].lastMessageAtMs ?? list[0].updatedAtMs ?? list[0].createdAtMs, i18n.language)}
													</span>
												)}
											</span>
											{/* What the bot is doing, how its last own run ended, its latest chat, or when it runs next. */}
											{working ? (
												<TextShimmer
													duration={2}
													className="truncate text-sm"
													style={{ '--foreground': 'var(--sidebar-foreground)' } as React.CSSProperties}
												>
													{bot.status?.task ?? t('bots.working', 'Working')}
												</TextShimmer>
											) : failure ? (
												<span className="truncate text-sm text-destructive" title={failure}>
													{t('bots.failedShort', 'Last run failed')}
												</span>
											) : (
												<span className="truncate text-sm text-sidebar-foreground">
													{list[0]?.title?.trim() || (bot.schedule ? describeSchedule(bot.schedule, t) : t('bots.noChats', 'No chats yet'))}
												</span>
											)}
										</span>
										{working && <LoaderCircle className="size-4 shrink-0 animate-spin text-amber-500" />}
										<ChevronRight className="size-4 shrink-0 text-sidebar-foreground" />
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
										</div>
									</div>
							</li>
						);
					})}
				</ul>
			</CollapsibleContent>
			{edit}
		</Collapsible>
	);
}
