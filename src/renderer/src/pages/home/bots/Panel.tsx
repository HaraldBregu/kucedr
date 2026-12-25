import {
	memo,
	useCallback,
	useEffect,
	useState,
	type CSSProperties,
	type ReactElement,
} from 'react';
import { createPortal } from 'react-dom';
import { CircleAlert, MoreVertical, PanelRight, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import { CHAT_TITLE_MAX, type AgentSessionSummary } from '@shared/agent_types';
import type { CodingHarnessInfo } from '@shared/coding_types';
import type { TerminalProgram } from '@shared/terminal';
import { SPLIT_ITEM_CLASS } from '@/components/app/base/page';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { Input } from '@/components/ui/input';
import { useChatSession } from '@/contexts/chat-session';
import { useNarrow } from '@/hooks/narrow';
import { cn } from '@/lib/utils';
import { Rows } from '../Rows';
import { BotEdit } from './Edit';
import { BotRow } from './Row';
import { BotSection } from './Section';
import { openBotChatMenu } from './chatMenu';
import { discardBotChats } from './discard';
import { openBotListMenu } from './listMenu';
import { ChatIcon } from './Kind';
import { BotPause } from './Pause';
import { Programs } from './Programs';
import { useChatSelection } from './selection';
import { newChat } from './start';
import { describeStarter } from './starter';
import { PauseToggle } from './Toggle';
import { pausable } from './pausable';
import { APP_EVENTS } from '@/lib/events';

const MIN_WIDTH = 240;
const NARROW_MIN_WIDTH = 200;
const MAX_WIDTH = 640;

// The right sidebar of a bot's chat: what the bot is working on, its chats, and how it is set up.
export const BotPanel = memo(function BotPanel({
	botId,
	fold = false,
}: {
	readonly botId?: string;
	// Hides the panel while true when it was shown, and shows it again after; the stored choice stays as it is.
	readonly fold?: boolean;
}): ReactElement | null {
	const { t } = useTranslation();
	const { sessionId, setSessionId, setSessionTitle } = useChatSession();
	const [found, setFound] = useState<{ bot: Bot; chats: AgentSessionSummary[]; bots: Bot[] }>();
	// A bot chat just started: it is not listed among the bot's chats until its first message.
	const [pending, setPending] = useState<{ botId: string; sessionId: string }>();
	// The bot as the form loaded it; a reload while the bot works must not reset what is being typed.
	const [setup, setSetup] = useState<Bot>();
	const { confirm, dialog } = useConfirmation();
	// The chat being renamed in place.
	const [renaming, setRenaming] = useState<string>();
	const [error, setError] = useState('');
	// The coding agents, for the names and icons of the bot's own and of its terminals.
	const [agents, setAgents] = useState<CodingHarnessInfo[]>([]);
	const [hidden, setHidden] = useState(() => localStorage.getItem('bot-panel-hidden') === '1');
	const [foldSeen, setFoldSeen] = useState(fold);
	const [folded, setFolded] = useState(false);
	if (fold !== foldSeen) {
		setFoldSeen(fold);
		if (fold && !hidden) setHidden(true);
		if (!fold && folded && hidden) setHidden(false);
		setFolded(fold && !hidden);
	}
	const [storedWidth, setWidth] = useState(() => Number(localStorage.getItem('bot-panel-width')) || 384);
	const minWidth = useNarrow() ? NARROW_MIN_WIDTH : MIN_WIDTH;
	const width = Math.max(minWidth, storedWidth);
	const selection = useChatSelection(found?.chats ?? [], sessionId);
	const resize = (next: number): void => {
		const clamped = Math.min(MAX_WIDTH, Math.max(minWidth, next));
		setWidth(clamped);
		localStorage.setItem('bot-panel-width', String(clamped));
	};

	const [changes, setChanges] = useState(0);
	const reload = (): void => setChanges((count) => count + 1);
	const load = useCallback((): void => {
		void window.bots
			.list()
			.then(async (list) => {
				const sessions = await window.bots.sessions();
				const entries = list.map((bot) => ({ bot, chats: sessions.filter((chat) => chat.bot === bot.id) }));
				const entry =
					entries.find((item) => item.chats.some((chat) => chat.id === sessionId)) ??
					(pending?.sessionId === sessionId
						? entries.find((item) => item.bot.id === pending.botId)
						: entries.find((item) => item.bot.id === botId));
				setFound(entry && { ...entry, chats: entry.chats.filter((chat) => !chat.archived || chat.id === sessionId), bots: list });
				setSetup((current) =>
					current?.id === entry?.bot.id &&
					(JSON.stringify({ ...current, status: undefined, paused: undefined, runs: undefined }) === JSON.stringify({ ...entry?.bot, status: undefined, paused: undefined, runs: undefined }))
						? current
						: entry?.bot
				);
			})
			.catch(() => setFound(undefined));
	}, [sessionId, pending, botId]);

	useEffect(() => {
		load();
		return window.agent.onSessionsChanged(load);
	}, [load, changes]);

	useEffect(() => {
		void window.coding
			.listHarnesses()
			.then(setAgents)
			.catch(() => undefined);
	}, []);

	useEffect(() => {
		const started = (event: Event): void =>
			setPending((event as CustomEvent<{ botId: string; sessionId: string }>).detail);
		window.addEventListener(APP_EVENTS.botChat, started);
		return () => window.removeEventListener(APP_EVENTS.botChat, started);
	}, []);

	useEffect(() => {
		const show = (): void => {
			setHidden(false);
			localStorage.setItem('bot-panel-hidden', '0');
		};
		window.addEventListener(APP_EVENTS.botSetup, show);
		return () => window.removeEventListener(APP_EVENTS.botSetup, show);
	}, []);

	if (!found) return null;
	const { bot, chats, bots } = found;
	const untitled = t('settings.chatHistory.untitled', 'Untitled');
	// The chats with ids were archived or deleted.
	const leave = (ids: string[]): void => {
		selection.clear();
		if (ids.includes(sessionId))
			setSessionId(chats.find((other) => !ids.includes(other.id))?.id ?? crypto.randomUUID());
		reload();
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
		void Promise.all(targets.map((item) => window.agent.archiveSession(item.id, true)))
			.then(() => leave(targets.map((item) => item.id)))
			.catch(() => setError(t('settings.chatHistory.errors.archive')));
	};
	const chat = (item: AgentSessionSummary, list = false): ReactElement => {
		const title = item.title?.trim() || untitled;
		const current = item.id === sessionId;
		const program = item.program ?? bot.harness?.id;
		const isSelected = selection.selected.has(item.id);
		const fail = (key: string) => (): void => setError(t(`settings.chatHistory.errors.${key}`));
		const menu = (): void => {
			const targets = selection.targets(item);
			if (!isSelected) selection.clear();
			setError('');
			openBotChatMenu({
				chat: item,
				title,
				coding: Boolean(bot.harness),
				count: targets.length,
				t,
				confirm,
				onNew: () => start(),
				onRename: () => setRenaming(item.id),
				onLeave: () => leave([item.id]),
				onDelete: () => remove(targets),
				onError: (key) => fail(key)(),
			});
		};
		if (list && renaming === item.id)
			return (
				<li key={item.id} className="flex min-w-0 items-center">
					<Input
						autoFocus
						maxLength={CHAT_TITLE_MAX}
						defaultValue={title}
						aria-label={t('common.rename', 'Rename')}
						className="h-7 min-w-0 flex-1 border-0 bg-transparent shadow-none outline-none focus-visible:outline-none! ring-0 focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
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
							if (!next || next === title) return;
							void window.agent
								.renameSession(item.id, next)
								.then(() => {
									if (current) setSessionTitle?.(next, item.id);
									reload();
								})
								.catch(fail('rename'));
						}}
					/>
				</li>
			);
		return (
			<li key={item.id} className="group/item relative flex min-w-0 items-center">
				<button
					type="button"
					aria-current={current ? 'page' : undefined}
					aria-pressed={isSelected ? true : undefined}
					className={cn(
						SPLIT_ITEM_CLASS,
						'h-7 min-w-0 flex-1 px-3 text-sidebar-foreground/70 group-hover/item:bg-sidebar-accent',
						current && 'font-medium text-sidebar-foreground',
						isSelected && 'bg-sidebar-accent text-sidebar-accent-foreground ring-1 ring-inset ring-sidebar-ring'
					)}
					onClick={(event) => {
						if (selection.click(event, item)) return;
						setSessionId(item.id);
						setSessionTitle?.(title, item.id);
					}}
					onKeyDown={(event) => selection.keyDown(event, item, remove)}
					onContextMenu={(event) => {
						event.preventDefault();
						menu();
					}}
				>
					{item.needs ? <CircleAlert className="text-amber-500" aria-hidden="true" /> : <ChatIcon chat={item} program={program} agents={agents} />}
					{item.runStatus ? (
						<TextShimmer
							duration={2}
							className="truncate"
							style={{ '--foreground': 'var(--sidebar-foreground)' } as CSSProperties}
						>
							{title}
						</TextShimmer>
					) : (
						<span className="truncate">{title}</span>
					)}
					{item.needs ? (
						<span className="ml-auto min-w-0 pl-2 text-xs text-amber-500" title={item.needs}>
							{item.needs}
						</span>
					) : item.paused ? (
						<span className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground">{t('bots.paused', 'Paused')}</span>
					) : item.delegatedBy && item.delegatedBy !== bot.id && (
						<span className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground">
							{describeStarter(item.delegatedBy, bots, t)}
						</span>
					)}
					{item.program && (
						<span className={cn('shrink-0 pl-2 text-xs text-muted-foreground', !item.needs && !item.paused && (!item.delegatedBy || item.delegatedBy === bot.id) && 'ml-auto')}>
							{agents.find((agent) => agent.id === item.program)?.name ?? item.program}
						</span>
					)}
				</button>
				<div className="absolute right-1 flex bg-sidebar-accent opacity-0 group-hover/item:opacity-100 focus-within:opacity-100 before:pointer-events-none before:absolute before:inset-y-0 before:right-full before:w-6 before:bg-linear-to-l before:from-sidebar-accent before:to-transparent">
					{pausable(item) && <PauseToggle bot={bot.id} session={item.id} paused={item.paused} onError={setError} variant="ghost" size="icon-xs" />}
					<Button type="button" variant="ghost" size="icon-xs" aria-label={t('common.more', 'More')} onClick={menu}>
						<MoreVertical />
					</Button>
				</div>
			</li>
		);
	};
	// The chats that wait for the user, background ones too, first.
	const waiting = chats.filter((item) => item.needs);
	const sessionsTitle = t('bots.chatList', 'Chats');
	// Starts a new chat with the bot, with program a terminal on it, and opens it.
	const start = (program?: TerminalProgram): void =>
		void newChat(bot, program)
			.then((id) => {
				setSessionId(id);
				setSessionTitle?.(bot.name, id);
				window.dispatchEvent(new Event(APP_EVENTS.focusChatInput));
			})
			.catch(() => setError(t('bots.errors.start', 'The chat could not be started.')));
	const toggle = (
		<Button
			type="button"
			variant="ghost"
			size="icon"
			aria-label={t('bots.togglePanel', 'Toggle bot sidebar')}
			aria-controls="bot-panel"
			aria-expanded={!hidden}
			title={t('bots.togglePanel', 'Toggle bot sidebar')}
			className={
				hidden
					? 'size-8 rounded-full max-[999px]:hidden'
					: 'size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-muted aria-expanded:hover:text-foreground max-[999px]:hidden dark:aria-expanded:hover:bg-muted/50'
			}
			style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
			onClick={() => {
				setHidden(!hidden);
				localStorage.setItem('bot-panel-hidden', hidden ? '0' : '1');
			}}
		>
			<PanelRight className="size-4" strokeWidth={1.8} />
		</Button>
	);

	if (hidden) {
		// ponytail: the navigation bar renders before this panel, so the slot exists once the bot has loaded.
		const slot = document.getElementById('bot-panel-slot');
		return slot && createPortal(toggle, slot);
	}

	return (
		<aside
			id="bot-panel"
			aria-label={bot.name}
			className="relative flex shrink-0 flex-col border-l border-sidebar-border/60 bg-sidebar text-sidebar-foreground max-[999px]:hidden"
			style={{ width }}
		>
			<button
				type="button"
				role="separator"
				aria-label={t('bots.resizePanel', 'Resize bot sidebar')}
				aria-orientation="vertical"
				aria-valuemin={minWidth}
				aria-valuemax={MAX_WIDTH}
				aria-valuenow={width}
				className="absolute inset-y-0 -left-1.5 z-20 w-3 cursor-col-resize touch-none outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-px after:-translate-x-1/2 hover:after:bg-sidebar-border focus-visible:after:bg-ring"
				onKeyDown={(event) => {
					if (event.key === 'ArrowLeft') resize(width + 8);
					if (event.key === 'ArrowRight') resize(width - 8);
				}}
				onPointerDown={(event) => {
					if (event.button !== 0) return;
					event.preventDefault();
					const startX = event.clientX;
					const move = (moved: PointerEvent): void => resize(width + startX - moved.clientX);
					const stop = (): void => {
						window.removeEventListener('pointermove', move);
						window.removeEventListener('pointerup', stop);
						window.removeEventListener('pointercancel', stop);
						document.body.style.cursor = '';
						document.body.style.userSelect = '';
					};
					document.body.style.cursor = 'col-resize';
					document.body.style.userSelect = 'none';
					window.addEventListener('pointermove', move);
					window.addEventListener('pointerup', stop);
					window.addEventListener('pointercancel', stop);
				}}
			/>
			{dialog}
			<BotEdit
				key={setup?.id}
				inline
				open
				bot={setup}
				runs={bot.runs}
				onSaved={(saved) => setSetup((current) => (current?.id === saved.id ? saved : current))}
				toolbar={toggle}
				top={
					<>
					<div className="overflow-hidden rounded-xl bg-muted/50">
						<BotPause bot={bot} chats={chats} />
					</div>
					{waiting.length > 0 && (
						<BotSection id="needs" bare title={t('bots.needsYou', 'Needs you')}>
							<ul className="flex min-w-0 flex-col gap-1">{waiting.map((item) => chat(item))}</ul>
						</BotSection>
					)}
					<BotSection
						id="chats"
						bare
						onContextMenu={(event) => {
							event.preventDefault();
							openBotListMenu({
								chats,
								picked: chats.filter((item) => selection.selected.has(item.id)),
								t,
								onNew: () => start(),
								onSelectAll: selection.all,
								onArchive: archive,
								onDelete: remove,
							});
						}}
						title={sessionsTitle}
						action={
							<>
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									aria-label={t('navigationBar.newChat', 'New chat')}
									title={t('navigationBar.newChat', 'New chat')}
									onClick={() => start()}
								>
									<Plus />
								</Button>
								<Programs fallback={bot.harness?.id ?? ''} agents={agents} onPick={start} />
							</>
						}
					>
						{error && (
							<p role="alert" className="px-3 pt-2 text-xs text-destructive">
								{error}
							</p>
						)}
						{chats.length === 0 && <p className="px-3 py-1 text-xs text-muted-foreground">{t('bots.noChats', 'No chats yet')}</p>}
						<nav aria-label={sessionsTitle}>
								<Rows items={chats} row={(item) => chat(item, true)} />
							</nav>
					</BotSection>
					</>
				}
			>
				<div className="overflow-hidden rounded-xl bg-muted/50">
					<BotRow
						title={<span className="text-destructive">{t('bots.delete', 'Delete bot')}</span>}
						onClick={() =>
							void confirm({
								title: t('bots.delete', 'Delete bot'),
								description: t('bots.confirmDelete', {
									name: bot.name,
									defaultValue: 'Delete {{name}}? Its chats move to your main chat list.',
								}),
								confirmLabel: t('common.delete', 'Delete'),
							}).then((confirmed) => {
								if (confirmed) void window.bots.remove(bot.id).catch(() => setError(t('bots.errors.delete', 'The bot could not be deleted.')));
							})
						}
					>
						<Trash2 className="size-4 shrink-0 text-destructive" aria-hidden="true" />
					</BotRow>
				</div>
			</BotEdit>
		</aside>
	);
});
