import { useEffect, useState, type CSSProperties, type MouseEvent, type ReactElement } from 'react';
import { MoreVertical, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { AgentSessionSummary } from '@shared/agent_types';
import type { Bot } from '@shared/bot';
import type { CodingHarnessInfo } from '@shared/coding_types';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { Input } from '@/components/ui/input';
import { useChatSession } from '@/contexts/chat-session';
import { BotRow } from '@/pages/home/bots/Row';
import { BotSection } from '@/pages/home/bots/Section';
import { ago } from '@/pages/home/bots/ago';
import { openBotChatMenu } from '@/pages/home/bots/chatMenu';
import { discardBotChats } from '@/pages/home/bots/discard';
import { ProgramIcon } from '@/pages/home/bots/Icon';
import { Programs } from '@/pages/home/bots/Programs';
import { useChatSelection } from '@/pages/home/bots/selection';
import { newChat } from '@/pages/home/bots/start';
import { describeTrigger } from '@/pages/home/bots/triggers/describe';
import { Engine } from './Engine';
import { Folder } from './Folder';
import { useWorkspaces } from './spaces';

const MIN_WIDTH = 240;
const MAX_WIDTH = 480;
const WIDTH_KEY = 'bots-window-details-width';
const clampWidth = (width: number): number => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width)));

// The right sidebar of the bots window: who the bot is, where it lives, what answers for it, its chats and what it does on its own.
export function Details({ bot, onSaved }: { readonly bot: Bot; readonly onSaved: (bot: Bot) => void }): ReactElement {
	const { t, i18n } = useTranslation();
	const { sessionId, setSessionId } = useChatSession();
	const [chats, setChats] = useState<AgentSessionSummary[]>([]);
	const [editingId, setEditingId] = useState<string>();
	const [error, setError] = useState('');
	const { confirm, dialog } = useConfirmation();
	const workspaces = useWorkspaces();
	// The coding agents, for the names and icons of a terminal bot's programs.
	const [agents, setAgents] = useState<CodingHarnessInfo[]>([]);
	const [width, setWidthState] = useState(() => clampWidth(Number(localStorage.getItem(WIDTH_KEY)) || 288));
	const setWidth = (next: number): void => {
		const clamped = clampWidth(next);
		setWidthState(clamped);
		localStorage.setItem(WIDTH_KEY, String(clamped));
	};
	useEffect(() => {
		let active = true;
		const load = (): void =>
			void window.bots
				.sessions(bot.id)
				.then((list) => {
					if (active) setChats(list);
				})
				.catch(() => undefined);
		setChats([]);
		load();
		const off = window.agent.onSessionsChanged(load);
		return () => {
			active = false;
			off();
		};
	}, [bot.id]);

	useEffect(() => {
		void window.coding
			.listHarnesses()
			.then(setAgents)
			.catch(() => undefined);
	}, []);

	const workspace = bot.workspace ?? DEFAULT_WORKSPACE;
	// A terminal bot's chats are terminal sessions, each on the program it started with.
	const terminal = bot.harness?.terminal;
	const selection = useChatSelection(chats, sessionId);
	const start = (): void => void newChat(bot).then(setSessionId).catch(() => undefined);
	// The chats with ids were archived or deleted.
	const leave = (ids: string[]): void => {
		selection.clear();
		const rest = chats.filter((item) => !ids.includes(item.id));
		setChats(rest);
		if (!ids.includes(sessionId)) return;
		const next = rest.find((item) => !item.delegatedBy);
		if (next) setSessionId(next.id);
		else start();
	};
	const remove = (targets: AgentSessionSummary[]): void => {
		setError('');
		void discardBotChats({ chats: targets, t, confirm })
			.then((ids) => {
				if (ids.length) leave(ids);
			})
			.catch(() => setError(t('settings.chatHistory.errors.delete')));
	};
	const archive = (targets: AgentSessionSummary[]): void => {
		setError('');
		void Promise.all(targets.map((chat) => window.agent.archiveSession(chat.id, true)))
			.then(() => leave(targets.map((chat) => chat.id)))
			.catch(() => setError(t('settings.chatHistory.errors.archive')));
	};
	// The list's own menu, from a right-click on its header: the selected chats or all of them.
	const openListMenu = (event: MouseEvent): void => {
		event.preventDefault();
		const picked = chats.filter((chat) => selection.selected.has(chat.id));
		void window.win
			.showContextMenu([
				{ id: 'new', label: t('navigationBar.newChat', 'New chat') },
				{ type: 'separator' as const },
				{ id: 'select-all', label: t('bots.selectAll', 'Select all'), enabled: chats.length > 0 },
				...(picked.length
					? [
							{ id: 'archive', label: t('bots.archiveSelected', { count: picked.length, defaultValue: 'Archive {{count}} selected' }) },
							{ id: 'delete', label: t('bots.deleteSelected', { count: picked.length, defaultValue: 'Delete {{count}} selected' }) },
						]
					: []),
				{ type: 'separator' as const },
				{ id: 'archive-all', label: t('bots.archiveAll', 'Archive all'), enabled: chats.length > 0 },
				{ id: 'delete-all', label: t('settings.chatHistory.deleteAll', 'Delete all chats'), enabled: chats.length > 0 },
			])
			.then((action) => {
				if (action === 'new') start();
				if (action === 'select-all') selection.all();
				if (action === 'archive') archive(picked);
				if (action === 'delete') remove(picked);
				if (action === 'archive-all') archive(chats);
				if (action === 'delete-all') remove(chats);
			});
	};

	return (
		<aside
			id="bot-details"
			aria-label={bot.name}
			className="relative flex shrink-0 flex-col max-[999px]:hidden"
			style={{ width }}
		>
			{/* Drag the left edge to resize; it sits over the gap next to the chat card. */}
			<button
				type="button"
				role="separator"
				aria-label={t('bots.resizePanel', 'Resize bot sidebar')}
				aria-orientation="vertical"
				aria-valuemin={MIN_WIDTH}
				aria-valuemax={MAX_WIDTH}
				aria-valuenow={width}
				title={t('bots.resizePanel', 'Resize bot sidebar')}
				className="absolute inset-y-0 -left-1.5 z-20 w-3 cursor-col-resize touch-none outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-px after:-translate-x-1/2 hover:after:bg-sidebar-border focus-visible:after:bg-ring"
				onKeyDown={(event) => {
					// The handle is on the left edge, so ArrowLeft makes the sidebar wider.
					const step = { ArrowLeft: 8, ArrowRight: -8 }[event.key];
					if (step !== undefined) setWidth(width + step);
					else if (event.key === 'Home') setWidth(MIN_WIDTH);
					else if (event.key === 'End') setWidth(MAX_WIDTH);
					else return;
					event.preventDefault();
				}}
				onPointerDown={(event) => {
					if (event.button !== 0) return;
					event.preventDefault();
					const startX = event.clientX;
					const startWidth = width;
					const previousCursor = document.body.style.cursor;
					const previousUserSelect = document.body.style.userSelect;
					document.body.style.cursor = 'col-resize';
					document.body.style.userSelect = 'none';
					const move = (moveEvent: PointerEvent): void => setWidth(startWidth - (moveEvent.clientX - startX));
					const stop = (): void => {
						window.removeEventListener('pointermove', move);
						window.removeEventListener('pointerup', stop);
						window.removeEventListener('pointercancel', stop);
						document.body.style.cursor = previousCursor;
						document.body.style.userSelect = previousUserSelect;
					};
					window.addEventListener('pointermove', move);
					window.addEventListener('pointerup', stop);
					window.addEventListener('pointercancel', stop);
				}}
			/>
			<div className="flex shrink-0 flex-col items-center gap-2 px-3 py-3 pt-12 text-center">
				<BotAvatarView avatar={bot.avatar} className="size-16" />
				<h2 className="text-sm font-medium">{bot.name}</h2>
				{bot.detail?.trim() && <p className="text-sm text-muted-foreground">{bot.detail.trim()}</p>}
			</div>
			<div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 py-3 pt-1">
				{/* Label over value: side by side they overlap in a sidebar this narrow. */}
				<div className="grid shrink-0 gap-3">
					<div className="min-w-0">
						<div className="text-xs text-muted-foreground">{t('bots.workspace', 'Workspace')}</div>
						<div className="text-sm break-words">
							{workspace === DEFAULT_WORKSPACE ? t('spaces.personal') : (workspaces.find((item) => item.id === workspace)?.name ?? workspace)}
						</div>
					</div>
					<Engine bot={bot} onSaved={onSaved} />
					<Folder bot={bot} onSaved={onSaved} />
				</div>
				<BotSection
					dense
					onContextMenu={openListMenu}
					title={terminal ? t('bots.terminalSessions', 'Terminal sessions') : t('bots.chatList', 'Chats')}
					action={
						terminal ? (
							<Programs fallback={bot.harness?.id ?? ''} agents={agents} onPick={(program) => void newChat(bot, program).then(setSessionId).catch(() => undefined)} />
						) : (
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								aria-label={t('navigationBar.newChat', 'New chat')}
								title={t('navigationBar.newChat', 'New chat')}
								onClick={start}
							>
								<Plus />
							</Button>
						)
					}
				>
					{chats.length === 0 && (
						<BotRow
							dense
							title={<span className="text-muted-foreground">{terminal ? t('bots.noSessions', 'No terminal sessions yet') : t('bots.noChats', 'No chats yet')}</span>}
						/>
					)}
					{chats.map((chat) => {
						const title = chat.title?.trim() || t('settings.chatHistory.untitled', 'Untitled');
						const program = bot.harness && (chat.program ?? bot.harness.id);
						// The same menu as the bot chats in the main window, from a right-click or the ⋮ button.
						const openMenu = (): void => {
							const targets = selection.targets(chat);
							if (!selection.selected.has(chat.id)) selection.clear();
							setError('');
							openBotChatMenu({
								chat,
								title,
								count: targets.length,
								t,
								confirm,
								onNew: start,
								onRename: () => setEditingId(chat.id),
								onLeave: () => leave([chat.id]),
								onDelete: () => remove(targets),
								onDeleteAll: () => remove(chats),
								onError: (key) => setError(t(`settings.chatHistory.errors.${key}`)),
							});
						};
						if (editingId === chat.id)
							return (
								<div key={chat.id} className="flex w-full">
									<div className="flex min-h-8 min-w-0 flex-1 items-center border-b border-border/60 py-1.5">
										<Input
											autoFocus
											maxLength={120}
											defaultValue={title}
											onFocus={(event) => event.currentTarget.select()}
											onKeyDown={(event) => {
												if (event.key === 'Enter') event.currentTarget.blur();
												if (event.key === 'Escape') {
													event.currentTarget.value = title;
													event.currentTarget.blur();
												}
											}}
											onBlur={(event) => {
												const nextTitle = event.currentTarget.value.trim();
												setEditingId(undefined);
												if (!nextTitle || nextTitle === title) return;
												setChats((current) => current.map((item) => (item.id === chat.id ? { ...item, title: nextTitle } : item)));
												void window.agent.renameSession(chat.id, nextTitle).catch(() => {
													setChats((current) => current.map((item) => (item.id === chat.id ? { ...item, title: chat.title } : item)));
													setError(t('settings.chatHistory.errors.rename'));
												});
											}}
											aria-label={`${t('common.rename', 'Rename')} ${title}`}
											className="h-8 min-w-0 flex-1 border-0 bg-transparent px-0 text-sm shadow-none outline-none ring-0 focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
										/>
									</div>
								</div>
							);
						return (
							<div key={chat.id} className="group/chat relative">
								<BotRow
									dense
									selected={selection.selected.has(chat.id)}
									onClick={(event) => {
										if (!selection.click(event, chat)) setSessionId(chat.id);
									}}
									onKeyDown={(event) => selection.keyDown(event, chat, remove)}
									onContextMenu={(event) => {
										event.preventDefault();
										openMenu();
									}}
									title={
										<span className="flex min-w-0 items-center gap-2">
											{program && <ProgramIcon program={program} agents={agents} />}
											{/* A chat at work shimmers, as in the main window's sidebar. */}
											{chat.runStatus ? (
												<TextShimmer
													duration={2}
													className={chat.id === sessionId ? 'block truncate font-medium' : 'block truncate'}
													style={{ '--foreground': 'var(--sidebar-foreground)' } as CSSProperties}
												>
													{title}
												</TextShimmer>
											) : (
												<span className={chat.id === sessionId ? 'block truncate font-medium' : 'block truncate'}>{title}</span>
											)}
										</span>
									}
								>
									{terminal && chat.program && (
										<span className="shrink-0 text-xs text-muted-foreground">{agents.find((agent) => agent.id === chat.program)?.name ?? chat.program}</span>
									)}
									<span className="shrink-0 text-xs text-muted-foreground group-focus-within/chat:invisible group-hover/chat:invisible">
										{ago(chat.lastMessageAtMs ?? chat.updatedAtMs ?? chat.createdAtMs, i18n.language)}
									</span>
								</BotRow>
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									aria-label={t('common.more', 'More')}
									title={t('common.more', 'More')}
									className="absolute top-1/2 right-0 -translate-y-1/2 opacity-0 group-hover/chat:opacity-100 focus-visible:opacity-100 group-focus-within/chat:opacity-100"
									onClick={openMenu}
								>
									<MoreVertical />
								</Button>
							</div>
						);
					})}
					{error && (
						<p role="alert" className="py-2 text-xs text-destructive">
							{error}
						</p>
					)}
				</BotSection>
				{bot.tasks && bot.tasks.length > 0 && (
					<BotSection dense title={t('bots.backgroundTasks', 'Background tasks')}>
						{/* ponytail: no bot list here, so a task started by another bot reads "another bot", not its name */}
						{bot.tasks.map((task) => (
							<BotRow dense key={task.id} title={<span className="line-clamp-2">{task.text}</span>} hint={describeTrigger(task.trigger, [], t)} />
						))}
					</BotSection>
				)}
			</div>
			{dialog}
		</aside>
	);
}
