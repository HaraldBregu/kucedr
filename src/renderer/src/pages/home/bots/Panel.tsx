import { Fragment, useCallback, useEffect, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Bot as BotIcon, Clock, History, LoaderCircle, PanelRight, Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import type { AgentSessionSummary } from '@shared/agent_types';
import { SPLIT_ITEM_CLASS } from '@/components/app/base/page';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Item, ItemContent, ItemIcon, ItemTitle } from '@/components/ui/item';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useChatSession } from '@/contexts/chat-session';
import { html } from '@/lib/html';
import { cn } from '@/lib/utils';
import { BotEdit } from './Edit';
import { BotMemory } from './Memory';
import { ago } from './ago';
import { BOT_TOOL_GROUPS } from './tools';
import { transcript } from '../transcript';
import { describeSchedule } from '../../settings/pages/tasks/schedule';
import { SettingsPanel, SettingsSection } from '../../settings/components';

const MIN_WIDTH = 240;
const MAX_WIDTH = 640;

// The right sidebar of a bot's chat: what the bot is working on, its chats, and how it is set up.
export function BotPanel(): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { sessionId, setSessionId, setSessionTitle } = useChatSession();
	const [found, setFound] = useState<{ bot: Bot; chats: AgentSessionSummary[] }>();
	// A bot chat just started: it is not listed among the bot's chats until its first message.
	const [pending, setPending] = useState<{ botId: string; sessionId: string }>();
	// The bot as the setup form loaded it; a reload while the bot works must not reset what is being typed.
	const [setup, setSetup] = useState<Bot>();
	const [active, setActive] = useState('home');
	const [editing, setEditing] = useState(false);
	const [expanded, setExpanded] = useState(false);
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
				const entries = await Promise.all(list.map(async (bot) => ({ bot, chats: await window.bots.sessions(bot.id) })));
				const entry =
					entries.find((item) => item.chats.some((chat) => chat.id === sessionId)) ??
					(pending?.sessionId === sessionId ? entries.find((item) => item.bot.id === pending.botId) : undefined);
				setFound(entry);
				setSetup((current) => (current?.id === entry?.bot.id ? current : entry?.bot));
			})
			.catch(() => setFound(undefined));
	}, [sessionId, pending]);

	useEffect(() => {
		load();
		return window.agent.onSessionsChanged(load);
	}, [load]);

	useEffect(() => {
		const started = (event: Event): void => setPending((event as CustomEvent<{ botId: string; sessionId: string }>).detail);
		window.addEventListener('kucedr:bot-chat', started);
		return () => window.removeEventListener('kucedr:bot-chat', started);
	}, []);

	useEffect(() => {
		const show = (): void => {
			setActive('home');
			setEditing(true);
			setHidden(false);
			localStorage.setItem('bot-panel-hidden', '0');
		};
		window.addEventListener('kucedr:bot-setup', show);
		return () => window.removeEventListener('kucedr:bot-setup', show);
	}, []);

	if (!found) return null;
	const { bot, chats } = found;
	const running = chats.filter((chat) => chat.runStatus === 'running' || chat.runStatus === 'queued');
	const working = Boolean(bot.status) || running.length > 0;
	const untitled = t('settings.chatHistory.untitled', 'Untitled');
	const fallback = t('bots.default', 'Default');
	const tools = BOT_TOOL_GROUPS.flatMap((group) =>
		group.tools.filter(([, id]) => !bot.toolsOff.includes(id)).map(([label, id, description]) => ({ icon: group.icon, label, id, description }))
	);
	const section = (title: string, children: ReactNode): ReactElement => (
		<SettingsSection title={title}>
			<SettingsPanel>{children}</SettingsPanel>
		</SettingsSection>
	);
	const chat = (item: AgentSessionSummary): ReactElement => {
		const title = item.title?.trim() || untitled;
		const current = item.id === sessionId;
		const fail = (key: string) => (): void => setError(t(`settings.chatHistory.errors.${key}`));
		const leave = (): void => {
			if (current) setSessionId(chats.find((other) => other.id !== item.id)?.id ?? crypto.randomUUID());
			load();
		};
		const menu = (): void => {
			void window.win
				.showContextMenu([
					{ id: 'rename', label: t('common.rename', 'Rename') },
					{ id: 'clear', label: t('settings.chatHistory.clear') },
					{ id: 'compact', label: t('settings.chatHistory.compact') },
					{ id: 'open-location', label: t('navigationBar.openLocation', 'Open location') },
					{ id: 'export:md', label: t('settings.chatHistory.exportMarkdown'), enabled: !item.runStatus },
					{ id: 'export:html', label: t('settings.chatHistory.exportHtml'), enabled: !item.runStatus },
					{ id: 'export:pdf', label: t('settings.chatHistory.exportPdf'), enabled: !item.runStatus },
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
								.then(() => window.dispatchEvent(new CustomEvent('kucedr:session-history-cleared', { detail: item.id })))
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
									if (result.status === 'compacted') window.dispatchEvent(new CustomEvent('kucedr:session-compacted', { detail: item.id }));
								})
								.catch(fail('compact'));
						});
					if (action === 'archive') void window.agent.archiveSession(item.id, true).then(leave).catch(fail('archive'));
					if (action === 'delete')
						void confirm({
							title: t('common.delete', 'Delete'),
							description: t('bots.confirmDeleteChat', { title, defaultValue: 'Delete {{title}}?' }),
							confirmLabel: t('common.delete', 'Delete'),
						}).then((confirmed) => {
							if (confirmed) void window.agent.deleteSession(item.id).then(leave).catch(fail('delete'));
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
						className="h-7 min-w-0 flex-1 border-0 bg-transparent shadow-none outline-none ring-0 focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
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
					className={cn(SPLIT_ITEM_CLASS, 'h-7 min-w-0 flex-1 text-sidebar-foreground/70 group-hover/item:bg-sidebar-accent', current && 'font-medium text-sidebar-foreground')}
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
						<TextShimmer duration={2} className="truncate" style={{ '--foreground': 'var(--sidebar-foreground)' } as CSSProperties}>
							{title}
						</TextShimmer>
					) : (
						<span className="truncate">{title}</span>
					)}
				</button>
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

	const details = (
		<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 px-4 py-3 text-13">
			{[
				[t('bots.setup.model', 'Model'), bot.model?.modelId ?? fallback],
				[t('bots.setup.effort', 'Effort'), bot.effort ?? fallback],
				[t('bots.setup.skills', 'Skills'), bot.skills ? String(bot.skills.length) : t('bots.setup.all', 'All')],
				[t('bots.tools', 'Tools'), String(tools.length)],
				[t('bots.setup.online', 'Online'), bot.online ? t('common.yes', 'Yes') : t('common.no', 'No')],
				[t('bots.setup.chats', 'Chats'), String(chats.length)],
				[t('bots.setup.created', 'Created'), new Date(bot.createdAt).toLocaleDateString(i18n.language)],
			].map(([label, value]) => (
				<Fragment key={label}>
					<dt className="text-muted-foreground">{label}</dt>
					<dd className="truncate text-right tabular-nums" title={value}>
						{value}
					</dd>
				</Fragment>
			))}
		</dl>
	);
	const names = (list: readonly string[]): ReactElement => (
		<div className="flex flex-wrap gap-1.5 px-4 py-3">
			{list.map((name) => (
				<Badge key={name} variant="secondary" className="font-mono font-normal">
					{name}
				</Badge>
			))}
		</div>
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
			<Tabs value={active} onValueChange={(next) => setActive(String(next))} className="min-h-0 flex-1 gap-0">
				<header className="flex h-12 shrink-0 items-center justify-between border-b border-sidebar-border/60 px-3" style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
					<TabsList style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}>
						<Tooltip>
							<TooltipTrigger render={<TabsTrigger value="home" aria-label={t('bots.tabs.home', 'Home')} />}>
								<BotIcon />
							</TooltipTrigger>
							<TooltipContent side="bottom">{t('bots.tabs.home', 'Home')}</TooltipContent>
						</Tooltip>
						<Tooltip>
							<TooltipTrigger render={<TabsTrigger value="chats" aria-label={t('bots.tabs.history', 'History')} />}>
								<History />
							</TooltipTrigger>
							<TooltipContent side="bottom">{t('bots.tabs.history', 'History')}</TooltipContent>
						</Tooltip>
					</TabsList>
					{toggle}
				</header>
				{editing ? (
					<TabsContent value="home" className="flex min-h-0 flex-col">
						<BotEdit
							inline
							open
							bot={setup}
							onOpenChange={setEditing}
							onSaved={(saved) => {
								setSetup(saved);
								setEditing(false);
								load();
							}}
						>
							{setup && <BotMemory id={setup.id} />}
						</BotEdit>
					</TabsContent>
				) : (
				<TabsContent value="home" className="flex min-h-0 flex-col gap-6 overflow-y-auto p-3">
					<div className="flex min-w-0 items-center gap-2.5">
						<span className="relative shrink-0">
							<BotAvatarView avatar={bot.avatar} className="size-10" />
							{working && <LoaderCircle className="absolute -right-1 -bottom-1 size-3.5 animate-spin rounded-full bg-sidebar text-amber-500" />}
						</span>
						<span className="grid min-w-0 flex-1 gap-0.5">
							<span className="truncate text-sm font-semibold">{bot.name}</span>
							<span className="truncate text-xs text-muted-foreground">{bot.status?.task ?? chats[0]?.title?.trim() ?? t('bots.noChats', 'No chats yet')}</span>
						</span>
						<Button type="button" variant="ghost" size="icon-sm" aria-label={t('bots.edit', 'Edit bot')} onClick={() => {
							setSetup(bot);
							setEditing(true);
						}}>
							<Settings />
						</Button>
					</div>
					{running.length > 0 && section(t('bots.inProgress', 'In progress'), <ul className="flex min-w-0 flex-col gap-1 p-1.5">{running.map(chat)}</ul>)}
					{bot.goal &&
						section(
							t('bots.automations', 'Automations'),
							<div className="flex min-w-0 items-start gap-2 px-4 py-3 text-sm" title={bot.goal}>
								<Clock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
								<span className="grid min-w-0 gap-0.5">
									<span className="truncate">{bot.goal}</span>
									<span className="truncate text-xs text-muted-foreground">{bot.schedule ? describeSchedule(bot.schedule, t) : t('bots.onDemand', 'On demand')}</span>
								</span>
							</div>
						)}
					{section(t('bots.details', 'Details'), details)}
					{bot.prompt &&
						section(
							t('bots.descriptionTitle', 'Description'),
							<div className="grid justify-items-start gap-1 px-4 py-3">
								<p className={cn('text-13 leading-5 whitespace-pre-wrap text-muted-foreground', !expanded && 'line-clamp-5')}>{bot.prompt}</p>
								<Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
									{expanded ? t('bots.showLess', 'Show less') : t('bots.showMore', 'Show more')}
								</Button>
							</div>
						)}
					{bot.skills && bot.skills.length > 0 && section(t('bots.setup.skills', 'Skills'), names(bot.skills))}
					{tools.length > 0 &&
						section(
							t('bots.tools', 'Tools'),
							tools.map(({ icon, label, id, description }) => (
								<Item key={id} className="border-b border-border/60 last:border-b-0" title={description}>
									<ItemIcon icon={icon} />
									<ItemContent className="min-w-0 flex-col items-start gap-0.5">
										<ItemTitle>{label}</ItemTitle>
										<p className="line-clamp-1 text-xs text-muted-foreground">{description}</p>
									</ItemContent>
									<Badge variant={bot.toolsAsk?.includes(id) ? 'outline' : 'secondary'} className="font-normal">
										{bot.toolsAsk?.includes(id) ? t('bots.toolsAsk', 'Ask first') : t('bots.toolsAllowed', 'Allowed')}
									</Badge>
								</Item>
							))
						)}
					{bot.runs &&
						bot.runs.length > 0 &&
						section(
							t('bots.recentRuns', 'Recent runs'),
							<ul className="grid gap-0.5 p-1.5">
								{bot.runs.map((run) => (
									<li key={run.at}>
										<Button
											type="button"
											variant="ghost"
											size="sm"
											className="w-full justify-start gap-2 font-normal"
											title={run.error}
											onClick={() => setSessionId(run.session)}
										>
											<Clock className={cn('size-4 shrink-0 text-muted-foreground', run.error && 'text-destructive')} aria-hidden />
											<span className="truncate">{run.error ? t('bots.failed', 'Failed') : run.trigger === 'schedule' ? t('bots.scheduled', 'Scheduled') : t('bots.manual', 'Manual')}</span>
											<span className="ml-auto shrink-0 text-xs text-muted-foreground">{ago(Date.parse(run.at), i18n.language)}</span>
										</Button>
									</li>
								))}
							</ul>
						)}
				</TabsContent>
				)}
				<TabsContent value="chats" className="min-h-0 overflow-y-auto p-3">
					{error && (
						<p role="alert" className="px-2.5 pb-2 text-xs text-destructive">
							{error}
						</p>
					)}
					{chats.length > 0 ? (
						<ul className="flex min-w-0 flex-col gap-1">{chats.map(chat)}</ul>
					) : (
						<Empty>
							<EmptyHeader>
								<EmptyMedia variant="icon">
									<History />
								</EmptyMedia>
								<EmptyTitle>{t('bots.noChats', 'No chats yet')}</EmptyTitle>
								<EmptyDescription>{t('bots.noChatsHint', 'Chats with {{name}} show up here.', { name: bot.name })}</EmptyDescription>
							</EmptyHeader>
						</Empty>
					)}
				</TabsContent>
			</Tabs>
		</aside>
	);
}
