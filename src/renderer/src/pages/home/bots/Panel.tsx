import {
	useCallback,
	useEffect,
	useState,
	type CSSProperties,
	type ReactElement,
	type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, MoreVertical, PanelRight, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import type { AgentSessionSummary } from '@shared/agent_types';
import { SPLIT_ITEM_CLASS } from '@/components/app/base/page';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { Input } from '@/components/ui/input';
import { useChatSession } from '@/contexts/chat-session';
import { html } from '@/lib/html';
import { cn } from '@/lib/utils';
import { BotEdit } from './Edit';
import { ago } from './ago';
import { BotRow } from './Row';
import { BotSection } from './Section';
import { transcript } from '../transcript';
import { newChat } from './start';
import { describeStarter } from './starter';

const MIN_WIDTH = 240;
const MAX_WIDTH = 640;

// The right sidebar of a bot's chat: what the bot is working on, its chats, and how it is set up.
export function BotPanel(): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { sessionId, setSessionId, setSessionTitle } = useChatSession();
	const [found, setFound] = useState<{ bot: Bot; chats: AgentSessionSummary[]; bots: Bot[] }>();
	// A bot chat just started: it is not listed among the bot's chats until its first message.
	const [pending, setPending] = useState<{ botId: string; sessionId: string }>();
	// The bot as the form loaded it; a reload while the bot works must not reset what is being typed.
	const [setup, setSetup] = useState<Bot>();
	const [editing, setEditing] = useState(false);
	const { confirm, dialog } = useConfirmation();
	// The chat being renamed in place.
	const [renaming, setRenaming] = useState<string>();
	const [error, setError] = useState('');
	const [hidden, setHidden] = useState(() => localStorage.getItem('bot-panel-hidden') === '1');
	const [width, setWidth] = useState(() => Number(localStorage.getItem('bot-panel-width')) || 384);
	const resize = (next: number): void => {
		const clamped = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, next));
		setWidth(clamped);
		localStorage.setItem('bot-panel-width', String(clamped));
	};

	const load = useCallback((): void => {
		void window.bots
			.list()
			.then(async (list) => {
				const entries = await Promise.all(
					list.map(async (bot) => ({ bot, chats: await window.bots.sessions(bot.id) }))
				);
				const entry =
					entries.find((item) => item.chats.some((chat) => chat.id === sessionId)) ??
					(pending?.sessionId === sessionId
						? entries.find((item) => item.bot.id === pending.botId)
						: undefined);
				setFound(entry && { ...entry, bots: list });
				setSetup((current) => (current?.id === entry?.bot.id ? current : entry?.bot));
			})
			.catch(() => setFound(undefined));
	}, [sessionId, pending]);

	useEffect(() => {
		load();
		return window.agent.onSessionsChanged(load);
	}, [load]);

	useEffect(() => {
		const started = (event: Event): void =>
			setPending((event as CustomEvent<{ botId: string; sessionId: string }>).detail);
		window.addEventListener('kucedr:bot-chat', started);
		return () => window.removeEventListener('kucedr:bot-chat', started);
	}, []);

	useEffect(() => {
		const show = (): void => {
			setEditing(true);
			setHidden(false);
			localStorage.setItem('bot-panel-hidden', '0');
		};
		window.addEventListener('kucedr:bot-setup', show);
		return () => window.removeEventListener('kucedr:bot-setup', show);
	}, []);

	if (!found) return null;
	const { bot, chats, bots } = found;
	const untitled = t('settings.chatHistory.untitled', 'Untitled');
	const chat = (item: AgentSessionSummary): ReactElement => {
		const title = item.title?.trim() || untitled;
		const current = item.id === sessionId;
		const fail = (key: string) => (): void => setError(t(`settings.chatHistory.errors.${key}`));
		const leave = (): void => {
			if (current)
				setSessionId(chats.find((other) => other.id !== item.id)?.id ?? crypto.randomUUID());
			load();
		};
		const menu = (): void => {
			void window.win
				.showContextMenu([
					{ id: 'rename', label: t('common.rename', 'Rename') },
					{ id: 'clear', label: t('settings.chatHistory.clear') },
					{ id: 'compact', label: t('settings.chatHistory.compact') },
					{ id: 'open-location', label: t('navigationBar.openLocation', 'Open location') },
					{
						id: 'export:md',
						label: t('settings.chatHistory.exportMarkdown'),
						enabled: !item.runStatus,
					},
					{
						id: 'export:html',
						label: t('settings.chatHistory.exportHtml'),
						enabled: !item.runStatus,
					},
					{
						id: 'export:pdf',
						label: t('settings.chatHistory.exportPdf'),
						enabled: !item.runStatus,
					},
					{ type: 'separator' as const },
					{ id: 'archive', label: t('settings.chatHistory.archive') },
					{ id: 'delete', label: t('common.delete', 'Delete') },
				])
				.then((action) => {
					setError('');
					if (action === 'rename') setRenaming(item.id);
					if (action === 'open-location') void window.agent.openSessionFolder(item.id);
					if (action?.startsWith('export:')) {
						const format = action.slice(7) as 'md' | 'html' | 'pdf';
						void window.agent
							.getLastMessages(item.id)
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
							.catch(fail('export'));
					}
					if (action === 'clear')
						void confirm({
							title: t('settings.chatHistory.clear', 'Clear chat'),
							description: t('settings.chatHistory.confirmClear', { title }),
							confirmLabel: t('common.clear', 'Clear'),
						}).then((confirmed) => {
							if (!confirmed) return;
							void window.agent
								.clearMessages(item.id)
								.then(() =>
									window.dispatchEvent(
										new CustomEvent('kucedr:session-history-cleared', { detail: item.id })
									)
								)
								.catch(fail('clear'));
						});
					if (action === 'compact')
						void confirm({
							title: t('settings.chatHistory.compact'),
							description: t('settings.chatHistory.confirmCompact', { title }),
							confirmLabel: t('settings.chatHistory.compact'),
						}).then((confirmed) => {
							if (!confirmed) return;
							void window.agent
								.compactSession(item.id)
								.then((result) => {
									if (result.status === 'compacted')
										window.dispatchEvent(
											new CustomEvent('kucedr:session-compacted', { detail: item.id })
										);
								})
								.catch(fail('compact'));
						});
					if (action === 'archive')
						void window.agent.archiveSession(item.id, true).then(leave).catch(fail('archive'));
					if (action === 'delete')
						void confirm({
							title: t('common.delete', 'Delete'),
							description: t('bots.confirmDeleteChat', {
								title,
								defaultValue: 'Delete {{title}}?',
							}),
							confirmLabel: t('common.delete', 'Delete'),
						}).then((confirmed) => {
							if (confirmed)
								void window.agent.deleteSession(item.id).then(leave).catch(fail('delete'));
						});
				});
		};
		if (renaming === item.id)
			return (
				<li key={item.id} className="flex min-w-0 items-center">
					<Input
						autoFocus
						maxLength={120}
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
									load();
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
					className={cn(
						SPLIT_ITEM_CLASS,
						'h-7 min-w-0 flex-1 text-sidebar-foreground/70 group-hover/item:bg-sidebar-accent',
						current && 'font-medium text-sidebar-foreground'
					)}
					onClick={() => {
						setSessionId(item.id);
						setSessionTitle?.(title, item.id);
					}}
					onContextMenu={(event) => {
						event.preventDefault();
						menu();
					}}
				>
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
					{item.delegatedBy && (
						<span className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground">
							{describeStarter(item.delegatedBy, bots, t)}
						</span>
					)}
				</button>
				<div className="absolute right-1 flex bg-sidebar-accent opacity-0 group-hover/item:opacity-100 focus-within:opacity-100 before:pointer-events-none before:absolute before:inset-y-0 before:right-full before:w-6 before:bg-linear-to-l before:from-sidebar-accent before:to-transparent">
					<Button type="button" variant="ghost" size="icon-xs" aria-label={t('common.more', 'More')} onClick={menu}>
						<MoreVertical />
					</Button>
				</div>
			</li>
		);
	};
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

	const value = (text: ReactNode): ReactElement => (
		<span className="shrink-0 px-2 text-sm text-muted-foreground tabular-nums">{text}</span>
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
				aria-valuemin={MIN_WIDTH}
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
				inline
				open
				bot={setup}
				editing={editing}
				onEditingChange={(next) => {
					if (next) setSetup(bot);
					setEditing(next);
				}}
				onSaved={(saved) => {
					setSetup(saved);
					setEditing(false);
					load();
				}}
				toolbar={toggle}
				top={
					chats.length > 0 && (
						<BotSection
							title={t('bots.chatList', 'Chats')}
							action={
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									aria-label={t('navigationBar.newChat', 'New chat')}
									title={t('navigationBar.newChat', 'New chat')}
									onClick={() =>
										void newChat(bot)
											.then((id) => {
												setSessionId(id);
												setSessionTitle?.(bot.name, id);
												window.dispatchEvent(new Event('kucedr:focus-chat-input'));
											})
											.catch(() => setError(t('bots.errors.start', 'The chat could not be started.')))
									}
								>
									<Plus />
								</Button>
							}
						>
							{error && (
								<p role="alert" className="px-3 pt-2 text-xs text-destructive">
									{error}
								</p>
							)}
							<ul className="flex min-w-0 flex-col gap-1 p-1.5">{chats.map(chat)}</ul>
						</BotSection>
					)
				}
			>
				{bot.runs && bot.runs.length > 0 && (
					<BotSection title={t('bots.recentRuns', 'Recent runs')}>
						{bot.runs.map((run) => (
							<BotRow
								key={run.at}
								onClick={() => setSessionId(run.session)}
								title={
									<span title={run.error} className={cn(run.error && 'text-destructive')}>
										{run.error ? t('bots.failed', 'Failed') : describeStarter(run.trigger, bots, t)}
									</span>
								}
							>
								{value(
									<span className="flex items-center gap-1.5">
										{ago(Date.parse(run.at), i18n.language)}
										<ChevronRight className="size-4" />
									</span>
								)}
							</BotRow>
						))}
					</BotSection>
				)}
			</BotEdit>
		</aside>
	);
}
