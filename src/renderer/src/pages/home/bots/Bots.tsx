import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, MoreVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot, BotAvatar } from '@shared/bot';
import type { AgentSessionSummary } from '@shared/agent_types';
import { BotAvatarView } from '@/components/app/bots/avatar';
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
import { BotEdit } from './Edit';

const PREVIEW: BotAvatar = { from: '#22c55e', to: '#0ea5e9', angle: 135, shadow: 'soft' };

// The Bots section of the home sidebar: a card per bot, each opening to its own chats.
export function Bots(): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { confirm, dialog } = useConfirmation();
	const { sessionId, setSessionId, setSessionTitle } = useChatSession();
	const [bots, setBots] = useState<Bot[]>([]);
	const [chats, setChats] = useState<Record<string, AgentSessionSummary[]>>({});
	const [open, setOpen] = useState<string[]>([]);
	const [editing, setEditing] = useState<{ bot?: Bot }>();
	const [error, setError] = useState('');

	const load = useCallback((): void => {
		void window.bots
			.list()
			.then(async (list) => {
				setBots(list);
				const entries = await Promise.all(list.map(async (bot) => [bot.id, await window.bots.sessions(bot.id)] as const));
				setChats(Object.fromEntries(entries));
			})
			.catch(() => setError(t('bots.errors.load', 'Bots could not be loaded.')));
	}, [t]);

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

	return (
		<SidebarGroup className="shrink-0 border-t border-sidebar-border px-2 pt-2 pb-1">
			{dialog}
			<div className="flex items-center">
				<SidebarGroupLabel className="flex-1 text-sidebar-foreground">{t('bots.title', 'Bots')}</SidebarGroupLabel>
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					className="text-muted-foreground"
					aria-label={t('bots.new', 'New bot')}
					onClick={() => setEditing({})}
				>
					<Plus className="size-4" />
				</Button>
			</div>
			{error && (
				<p role="alert" className="px-2 pb-1 text-xs text-destructive">
					{error}
				</p>
			)}
			{bots.length === 0 ? (
				<button
					type="button"
					onClick={() => setEditing({})}
					className="flex min-h-24 items-center gap-3 rounded-lg border border-dashed border-sidebar-border p-4 text-left transition-colors hover:bg-sidebar-accent/50"
				>
					<BotAvatarView avatar={PREVIEW} className="size-10 opacity-70" />
					<span className="min-w-0 flex-1">
						<span className="block text-sm font-medium text-sidebar-foreground">{t('bots.empty', 'Create a bot')}</span>
						<span className="block text-xs text-muted-foreground">{t('bots.emptyHint', 'An agent with its own prompt, model and tools')}</span>
					</span>
					<Plus className="size-4 shrink-0 text-muted-foreground" />
				</button>
			) : (
				<ul className="no-scrollbar flex max-h-72 min-w-0 flex-col gap-1.5 overflow-y-auto">
					{bots.map((bot) => {
						const list = chats[bot.id] ?? [];
						const working = list.some((chat) => chat.runStatus === 'running' || chat.runStatus === 'queued');
						const expanded = open.includes(bot.id);
						return (
							<li key={bot.id}>
								<Collapsible
									open={expanded}
									onOpenChange={(next) => setOpen((current) => (next ? [...current, bot.id] : current.filter((id) => id !== bot.id)))}
									className="rounded-lg border border-sidebar-border bg-sidebar-accent/30"
								>
									<div className="group/bot flex items-center gap-2 p-2">
										<button
											type="button"
											className="flex min-w-0 flex-1 items-center gap-2 text-left"
											onClick={() => (list[0] ? show(bot, list[0].id, list[0].title || bot.name) : startChat(bot))}
										>
											<BotAvatarView avatar={bot.avatar} className="size-7" />
											<span className="min-w-0 flex-1">
												<span className="flex items-center gap-1.5">
													<span className="truncate text-sm font-medium text-sidebar-foreground">{bot.name}</span>
													<span
														role="img"
														aria-label={working ? t('bots.working', 'Working') : t('bots.idle', 'Idle')}
														className={cn('size-1.5 shrink-0 rounded-full', working ? 'bg-emerald-500' : 'bg-muted-foreground/40')}
													/>
												</span>
												{bot.prompt && <span className="line-clamp-1 text-xs text-muted-foreground">{bot.prompt}</span>}
											</span>
										</button>
										<DropdownMenu>
											<DropdownMenuTrigger asChild>
												<Button type="button" variant="ghost" size="icon-xs" className="text-muted-foreground" aria-label={t('bots.actions', { name: bot.name, defaultValue: '{{name}} actions' })}>
													<MoreVertical />
												</Button>
											</DropdownMenuTrigger>
											<DropdownMenuContent align="end">
												<DropdownMenuItem onSelect={() => startChat(bot)}>
													<Plus />
													{t('navigationBar.newChat', 'New chat')}
												</DropdownMenuItem>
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
											render={<Button type="button" variant="ghost" size="icon-xs" className="text-muted-foreground" />}
											aria-label={t('bots.chats', { name: bot.name, defaultValue: '{{name}} chats' })}
										>
											<ChevronRight className={cn('transition-transform', expanded && 'rotate-90')} />
										</CollapsibleTrigger>
									</div>
									<CollapsibleContent>
										<ul className="flex min-w-0 flex-col gap-0.5 px-2 pb-2">
											<li>
												<button type="button" className={cn(SPLIT_ITEM_CLASS, 'h-7 w-full gap-1.5 text-sidebar-foreground/70')} onClick={() => startChat(bot)}>
													<Plus className="size-3.5" />
													{t('navigationBar.newChat', 'New chat')}
												</button>
											</li>
											{list.map((chat) => {
												const title = chat.title?.trim() || t('settings.chatHistory.untitled', 'Untitled');
												const active = chat.id === sessionId;
												return (
													<li key={chat.id}>
														<button
															type="button"
															aria-current={active ? 'page' : undefined}
															className={cn(SPLIT_ITEM_CLASS, 'h-7 w-full text-sidebar-foreground/70', active && cn(SPLIT_ITEM_ACTIVE_CLASS, 'font-medium text-sidebar-foreground'))}
															onClick={() => show(bot, chat.id, title)}
														>
															<span className="truncate">{title}</span>
														</button>
													</li>
												);
											})}
										</ul>
									</CollapsibleContent>
								</Collapsible>
							</li>
						);
					})}
				</ul>
			)}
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
		</SidebarGroup>
	);
}
