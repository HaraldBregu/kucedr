import { useCallback, useEffect, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Clock, House, LoaderCircle, MessagesSquare, PanelRight, Plug, Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import type { AgentSessionSummary } from '@shared/agent_types';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useChatSession } from '@/contexts/chat-session';
import { cn } from '@/lib/utils';
import { BotEdit } from './Edit';
import { ago } from './ago';
import { describeSchedule } from '../../settings/pages/tasks/schedule';

const MIN_WIDTH = 240;
const MAX_WIDTH = 640;

// The right sidebar of a bot's chat: what the bot is working on, its chats, and how it is set up.
export function BotPanel(): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { sessionId, setSessionId, setSessionTitle } = useChatSession();
	const [found, setFound] = useState<{ bot: Bot; chats: AgentSessionSummary[] }>();
	// The bot as the setup form loaded it; a reload while the bot works must not reset what is being typed.
	const [setup, setSetup] = useState<Bot>();
	const [active, setActive] = useState('home');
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
				const entry = entries.find((item) => item.chats.some((chat) => chat.id === sessionId));
				setFound(entry);
				setSetup((current) => (current?.id === entry?.bot.id ? current : entry?.bot));
			})
			.catch(() => setFound(undefined));
	}, [sessionId]);

	useEffect(() => {
		load();
		return window.agent.onSessionsChanged(load);
	}, [load]);

	useEffect(() => {
		const show = (): void => {
			setActive('setup');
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
	const section = (title: string, children: ReactNode): ReactElement => (
		<Collapsible defaultOpen className="group/section">
			<CollapsibleTrigger render={<Button type="button" variant="ghost" size="sm" className="w-full justify-start gap-2 text-muted-foreground hover:bg-transparent aria-expanded:bg-transparent" />}>
				<ChevronDown className="size-4 transition-transform group-data-closed/section:-rotate-90" aria-hidden />
				{title}
			</CollapsibleTrigger>
			<CollapsibleContent>{children}</CollapsibleContent>
		</Collapsible>
	);
	const chat = (item: AgentSessionSummary, spinner: boolean): ReactElement => {
		const title = item.title?.trim() || untitled;
		return (
			<li key={item.id}>
				<Button
					type="button"
					variant="ghost"
					size="sm"
					className="w-full justify-start gap-2 font-normal aria-[current=page]:bg-sidebar-accent"
					aria-current={item.id === sessionId ? 'page' : undefined}
					onClick={() => {
						setSessionId(item.id);
						setSessionTitle?.(title, item.id);
					}}
				>
					{spinner && <LoaderCircle className="size-4 shrink-0 animate-spin text-amber-500" aria-hidden />}
					<span className="truncate">{title}</span>
					{!spinner && (
						<span className="ml-auto shrink-0 text-xs text-muted-foreground">
							{ago(item.lastMessageAtMs ?? item.updatedAtMs ?? item.createdAtMs, i18n.language)}
						</span>
					)}
				</Button>
			</li>
		);
	};
	const tab = (value: string, label: string, icon: ReactElement): ReactElement => (
		<TabsTrigger value={value} aria-label={label} title={label} className="group/tab h-8 flex-none rounded-full px-2 text-muted-foreground data-active:bg-sidebar-accent data-active:shadow-none">
			{icon}
			<span className="hidden group-data-active/tab:inline">{label}</span>
		</TabsTrigger>
	);
	const toggle = (
		<Button
			type="button"
			variant="ghost"
			size="icon"
			aria-label={t('bots.togglePanel', 'Toggle bot sidebar')}
			aria-controls="bot-panel"
			aria-expanded={!hidden}
			title={t('bots.togglePanel', 'Toggle bot sidebar')}
			className="size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-muted aria-expanded:hover:text-foreground max-[999px]:hidden dark:aria-expanded:hover:bg-muted/50"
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
		<dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 px-2.5 text-sm">
			{[
				[t('bots.setup.model', 'Model'), bot.model?.modelId ?? fallback],
				[t('bots.setup.effort', 'Effort'), bot.effort ?? fallback],
				[t('bots.setup.skills', 'Skills'), bot.skills ? String(bot.skills.length) : t('bots.setup.all', 'All')],
				[t('bots.setup.toolsOff', 'Tools switched off'), String(bot.toolsOff.length)],
				[t('bots.setup.online', 'Online'), bot.online ? t('common.yes', 'Yes') : t('common.no', 'No')],
				[t('bots.setup.chats', 'Chats'), String(chats.length)],
				[t('bots.setup.created', 'Created'), new Date(bot.createdAt).toLocaleDateString(i18n.language)],
			].map(([label, value]) => (
				<div key={label} className="contents">
					<dt className="text-muted-foreground">{label}</dt>
					<dd className="truncate text-right">{value}</dd>
				</div>
			))}
		</dl>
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
			<Tabs value={active} onValueChange={(next) => setActive(String(next))} className="min-h-0 flex-1 gap-0">
				<header className="flex h-12 shrink-0 items-center justify-between border-b border-sidebar-border/60 px-3" style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
					<TabsList className="gap-1 bg-transparent p-0" style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}>
						{tab('home', t('bots.tabs.home', 'Home'), <House strokeWidth={1.8} />)}
						{tab('chats', t('bots.tabs.chats', 'Chats'), <MessagesSquare strokeWidth={1.8} />)}
						{tab('setup', t('bots.tabs.setup', 'Setup'), <Plug strokeWidth={1.8} />)}
					</TabsList>
					{toggle}
				</header>
				<TabsContent value="home" className="flex min-h-0 flex-col gap-3 overflow-y-auto p-3">
					<div className="flex min-w-0 items-center gap-2.5">
						<span className="relative shrink-0">
							<BotAvatarView avatar={bot.avatar} className="size-10" />
							{working && <LoaderCircle className="absolute -right-1 -bottom-1 size-3.5 animate-spin rounded-full bg-sidebar text-amber-500" />}
						</span>
						<span className="grid min-w-0 flex-1 gap-0.5">
							<span className="truncate text-sm font-medium">{bot.name}</span>
							<span className="truncate text-xs text-muted-foreground">{bot.status?.task ?? chats[0]?.title?.trim() ?? t('bots.noChats', 'No chats yet')}</span>
						</span>
						<Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground" aria-label={t('bots.edit', 'Edit bot')} onClick={() => setActive('setup')}>
							<Settings className="size-4" strokeWidth={1.8} />
						</Button>
					</div>
					{running.length > 0 && section(t('bots.inProgress', 'In progress'), <ul className="grid gap-0.5">{running.map((item) => chat(item, true))}</ul>)}
					{bot.goal &&
						section(
							t('bots.automations', 'Automations'),
							<div className="flex min-w-0 items-start gap-2 px-2.5 py-1.5 text-sm" title={bot.goal}>
								<Clock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
								<span className="grid min-w-0 gap-0.5">
									<span className="truncate">{bot.goal}</span>
									<span className="truncate text-xs text-muted-foreground">{bot.schedule ? describeSchedule(bot.schedule, t) : t('bots.onDemand', 'On demand')}</span>
								</span>
							</div>
						)}
					{section(t('bots.details', 'Details'), details)}
					{section(t('bots.instructions', 'Instructions'), <p className="px-2.5 text-xs whitespace-pre-wrap text-muted-foreground">{bot.prompt}</p>)}
					{bot.skills && bot.skills.length > 0 && section(t('bots.setup.skills', 'Skills'), <p className="px-2.5 text-xs text-muted-foreground">{bot.skills.join(', ')}</p>)}
					{bot.toolsOff.length > 0 && section(t('bots.setup.toolsOff', 'Tools switched off'), <p className="px-2.5 text-xs text-muted-foreground">{bot.toolsOff.join(', ')}</p>)}
					{bot.runs &&
						bot.runs.length > 0 &&
						section(
							t('bots.recentRuns', 'Recent runs'),
							<ul className="grid gap-0.5">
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
				<TabsContent value="chats" className="min-h-0 overflow-y-auto p-3">
					<ul className="grid gap-0.5">{chats.map((item) => chat(item, false))}</ul>
				</TabsContent>
				<TabsContent value="setup" className="flex min-h-0 flex-col">
					<BotEdit
						inline
						open
						bot={setup}
						onSaved={(saved) => {
							setSetup(saved);
							load();
						}}
					/>
				</TabsContent>
			</Tabs>
		</aside>
	);
}
