import { useEffect, useState, type CSSProperties, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import { Briefcase, CircleAlert, MoreVertical, Pencil } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { CHAT_TITLE_MAX, type AgentSessionSummary } from '@shared/agent_types';
import type { Bot } from '@shared/bot';
import type { CodingHarnessInfo } from '@shared/coding_types';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { Input } from '@/components/ui/input';
import { SidebarMenuButton } from '@/components/ui/sidebar';
import { openChat } from '@/chat/open';
import { useChatSession } from '@/contexts/chat-session';
import { cn } from '@/lib/utils';
import { BotRow } from '@/pages/home/bots/Row';
import { BotSection } from '@/pages/home/bots/Section';
import { ago } from '@/pages/home/bots/ago';
import { openBotChatMenu } from '@/pages/home/bots/chatMenu';
import { discardBotChats } from '@/pages/home/bots/discard';
import { openBotListMenu } from '@/pages/home/bots/listMenu';
import { confirmTask } from '@/pages/home/bots/confirmTask';
import { BotEdit } from '@/pages/home/bots/Edit';
import { ChatIcon } from '@/pages/home/bots/Kind';
import { CreateChat } from '@/pages/home/bots/Create';
import { Description } from '@/pages/home/bots/Description';
import { Programs } from '@/pages/home/bots/Programs';
import { PauseToggle } from '@/pages/home/bots/Toggle';
import { pausable } from '@/pages/home/bots/pausable';
import { useChatSelection } from '@/pages/home/bots/selection';
import { newChat } from '@/pages/home/bots/start';
import { TaskSummary } from '@/pages/home/bots/Summary';
import { openTaskMenu } from '@/pages/home/bots/taskMenu';
import { taskPaused } from '@shared/bot_paused';
import { Engine } from './Engine';
import { Folder } from './Folder';
import { useWorkspaces } from './spaces';

const MIN_WIDTH = 240;
const MAX_WIDTH = 480;
const WIDTH_KEY = 'bots-window-details-width';
const clampWidth = (width: number): number => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width)));

// The right sidebar of the bots window: who the bot is, where it lives, what answers for it, its chats and what it does on its own.
export function Details({ bot, onSaved, toolbar }: { readonly bot: Bot; readonly onSaved: (bot: Bot) => void; readonly toolbar?: ReactNode }): ReactElement {
	const { t, i18n } = useTranslation();
	const { sessionId, setSessionId } = useChatSession();
	const [listed, setChats] = useState<AgentSessionSummary[]>([]);
	const [editingId, setEditingId] = useState<string>();
	// The editor page that is open, name and description or a background task's, with the bot as it was then: a reload while it works must not reset what is being typed.
	const [opened, setOpened] = useState<{ readonly bot: Bot; readonly page: 'about' | { readonly task: string } }>();
	const [error, setError] = useState('');
	const { confirm, dialog } = useConfirmation();
	const workspaces = useWorkspaces();
	// The coding agents, for the names and icons of the bot's own and of its terminals.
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
		setOpened(undefined);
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
	const chats = listed.filter((chat) => chat.id === sessionId || (!chat.archived && (!chat.channelId || chat.needs)));
	const selection = useChatSelection(chats, sessionId);
	const start = (harness?: string): void => void newChat(bot, undefined, harness).then(setSessionId).catch(() => setError(t('bots.errors.start', 'The chat could not be started.')));
	// The chats with ids were archived or deleted.
	const leave = (ids: string[]): void => {
		selection.clear();
		setChats((current) => current.filter((item) => !ids.includes(item.id)));
		if (!openChat.id || !ids.includes(openChat.id)) return;
		const next = chats.find((item) => !ids.includes(item.id) && !item.delegatedBy && !item.channelId);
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
	const edit = (page: 'about' | { readonly task: string }): void => {
		setError('');
		setOpened({ bot, page });
	};
	const shown = opened?.page;
	const editing = opened?.bot.id === bot.id && (shown === 'about' || bot.tasks?.some((task) => task.id === shown?.task)) ? opened : undefined;
	const runTask = (id: string): void =>
		void confirmTask('run', t, confirm).then((confirmed) => {
			if (!confirmed) return;
			setError('');
			void window.bots.run(bot.id, id).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
		});
	const pauseTask = (id: string, paused: boolean): void => {
		setError('');
		void window.bots.pause(bot.id, paused, { task: id }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	};
	const disableTask = (id: string, disabled: boolean): void => {
		setError('');
		void window.bots
			.update(bot.id, { ...bot, tasks: bot.tasks?.map((task) => (task.id === id ? { ...task, disabled } : task)) }, { fields: [], tasks: [id] })
			.then(onSaved)
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	};
	const removeTask = (id: string): void =>
		void confirmTask('remove', t, confirm).then((confirmed) => {
			if (!confirmed) return;
			setError('');
			void window.bots
				.update(bot.id, { ...bot, tasks: bot.tasks?.filter((task) => task.id !== id) }, { fields: [], tasks: [id] })
				.then(onSaved)
				.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
		});
	const openListMenu = (event: MouseEvent): void => {
		event.preventDefault();
		openBotListMenu({
			chats,
			picked: chats.filter((chat) => selection.selected.has(chat.id)),
			t,
			onNew: start,
			onSelectAll: selection.all,
			onArchive: archive,
			onDelete: remove,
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
			{editing && (
				<BotEdit
					key={editing.page === 'about' ? 'about' : editing.page.task}
					inline
					open
					bot={editing.bot}
					runs={bot.runs}
					page={editing.page}
					toolbar={toolbar}
					onBack={() => setOpened(undefined)}
					onSaved={(saved) => {
						setOpened((current) => current && current.bot.id === saved.id ? { ...current, bot: saved } : current);
						onSaved(saved);
					}}
					onRefused={setError}
				/>
			)}
			{!editing && (
				<div className="flex h-12 shrink-0 items-center justify-end px-2.5" style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
					{toolbar}
				</div>
			)}
			<div className={cn('flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pb-3 [&>*]:shrink-0', editing && 'hidden')}>
				<div className="flex items-start gap-2">
					<BotAvatarView avatar={bot.avatar} className="size-8 shrink-0" />
					<div className="min-w-0 flex-1 space-y-0.5 wrap-anywhere">
						<h2 className="text-sm font-medium text-sidebar-foreground">{bot.name}</h2>
						{bot.detail?.trim() && <p className="text-xs text-muted-foreground">{bot.detail.trim()}</p>}
					</div>
					<Button
						type="button"
						variant="ghost"
						size="icon-xs"
						className="shrink-0 text-muted-foreground"
						aria-label={t('bots.editAbout', 'Edit name and description')}
						title={t('bots.editAbout', 'Edit name and description')}
						onClick={() => edit('about')}
					>
						<Pencil />
					</Button>
				</div>
				{bot.description?.trim() && <Description key={bot.id} text={bot.description.trim()} />}
				<div className="@container shrink-0 overflow-hidden rounded-xl bg-muted/50">
					<BotRow stack icon={Briefcase} title={t('bots.workspace', 'Workspace')}>
						<span className="min-w-0 px-2 text-sm wrap-anywhere text-muted-foreground @[320px]:max-w-[55%]">
							{workspace === DEFAULT_WORKSPACE ? t('spaces.personal') : (workspaces.find((item) => item.id === workspace)?.name ?? workspace)}
						</span>
					</BotRow>
					<Engine bot={bot} onSaved={onSaved} />
					<Folder bot={bot} onSaved={onSaved} />
				</div>
				<BotSection
					id="chats"
					count={chats.length}
					dense
					onContextMenu={openListMenu}
					title={t('bots.chatList', 'Chats')}
					action={
						bot.disabled ? undefined : (
							<>
								<CreateChat onStart={start} />
								<Programs agents={agents} onPick={(program) => void newChat(bot, program).then(setSessionId).catch(() => undefined)} />
							</>
						)
					}
				>
					{chats.length === 0 && (
						<BotRow
							dense
							title={<span className="text-muted-foreground">{t('bots.noChats', 'No chats yet')}</span>}
						/>
					)}
					{chats.map((chat) => {
						const title = chat.title?.trim() || t('settings.chatHistory.untitled', 'Untitled');
						const program = chat.program ?? chat.harness;
						// The same menu as the bot chats in the main window, from a right-click or the ⋮ button.
						const openMenu = (): void => {
							const targets = selection.targets(chat);
							if (!selection.selected.has(chat.id)) selection.clear();
							setError('');
							openBotChatMenu({
								chat,
								title,
								coding: Boolean(program),
								count: targets.length,
								t,
								confirm,
								onNew: start,
								onRename: () => setEditingId(chat.id),
								onLeave: () => leave([chat.id]),
								onDelete: () => remove(targets),
								onError: (key) => setError(t(`settings.chatHistory.errors.${key}`)),
							});
						};
						if (editingId === chat.id)
							return (
								<div key={chat.id} className="flex w-full">
									<div className="flex min-h-8 min-w-0 flex-1 items-center border-b border-border/60 py-1.5">
										<Input
											autoFocus
											maxLength={CHAT_TITLE_MAX}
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
							<div key={chat.id} className="group/chat relative -mx-1.5">
								<SidebarMenuButton
									type="button"
									isActive={chat.id === sessionId}
									aria-current={chat.id === sessionId}
									aria-pressed={selection.selected.has(chat.id) || undefined}
									className="h-auto min-h-9 rounded-lg p-1.5 text-xs aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-ring"
									onClick={(event) => {
										if (!selection.click(event, chat)) setSessionId(chat.id);
									}}
									onKeyDown={(event) => selection.keyDown(event, chat, remove)}
									onContextMenu={(event) => {
										event.preventDefault();
										openMenu();
									}}
								>
									{chat.needs ? <CircleAlert className="size-3.5 shrink-0 text-amber-500" aria-hidden="true" /> : <ChatIcon chat={chat} program={program} agents={agents} />}
									<span className="grid min-w-0 flex-1 gap-0.5">
										{chat.runStatus ? (
											<TextShimmer duration={2} className="truncate" style={{ '--foreground': 'var(--sidebar-foreground)' } as CSSProperties}>
												{title}
											</TextShimmer>
										) : (
											<span className="truncate">{title}</span>
										)}
										{(chat.needs || chat.program) && (
											<span className="flex min-w-0 gap-2 font-normal text-muted-foreground">
												{chat.needs && <span className="truncate text-amber-500" title={chat.needs}>{chat.needs}</span>}
												{chat.program && <span className="truncate">{chat.program === 'shell' ? t('bots.typeTerminal', 'Terminal') : (agents.find((agent) => agent.id === chat.program)?.name ?? chat.program)}</span>}
											</span>
										)}
									</span>
									<span className={cn(
										'shrink-0 text-right font-normal text-muted-foreground group-focus-within/chat:invisible group-hover/chat:invisible',
										pausable(chat) ? 'min-w-12' : 'min-w-6'
									)}>
										{chat.paused ? t('bots.paused', 'Paused') : ago(chat.lastMessageAtMs ?? chat.updatedAtMs ?? chat.createdAtMs, i18n.language)}
									</span>
								</SidebarMenuButton>
								<div className="absolute top-1/2 right-0 flex -translate-y-1/2 opacity-0 group-hover/chat:opacity-100 group-focus-within/chat:opacity-100">
									{pausable(chat) && <PauseToggle bot={bot.id} session={chat.id} paused={chat.paused} onError={setError} variant="ghost" size="icon-xs" />}
									<Button type="button" variant="ghost" size="icon-xs" aria-label={t('common.more', 'More')} title={t('common.more', 'More')} onClick={openMenu}>
										<MoreVertical className="size-3.5" />
									</Button>
								</div>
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
					<BotSection id="tasks" count={bot.tasks.length} dense title={t('bots.backgroundTasks', 'Background tasks')}>
						{/* ponytail: no bot list here, so a task started by another bot reads "another bot", not its name */}
						{bot.tasks.map((task) => (
							<TaskSummary
								key={task.id}
								dense
								task={task}
								tasks={bot.tasks ?? []}
								paused={Boolean(task.trigger && taskPaused(bot.runs, task.id))}
								onOpen={() => edit({ task: task.id })}
								onMenu={() =>
									openTaskMenu({
										canRun: true,
										paused: task.paused,
										disabled: task.disabled,
										t,
										onOpen: () => edit({ task: task.id }),
										onRun: () => runTask(task.id),
										onPause: task.trigger ? () => pauseTask(task.id, !task.paused) : undefined,
										onDisable: () => disableTask(task.id, !task.disabled),
										onRemove: () => removeTask(task.id),
									})
								}
							/>
						))}
					</BotSection>
				)}
			</div>
			{dialog}
		</aside>
	);
}
