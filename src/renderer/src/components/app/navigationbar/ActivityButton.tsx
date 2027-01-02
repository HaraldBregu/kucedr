import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Bell, Square } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { CodingActivitySession } from '@shared/coding_types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useActivity } from '@/hooks/activity';
import { useBoard } from '@/hooks/board';
import { useRuns } from '@/hooks/runs';
import { useSpaces } from '@/spaces/context';
import { scoped } from '@/spaces/scoped';
import { useTasks } from '@/hooks/tasks';
import { ActivityAgent } from './ActivityAgent';
import { ActivityBot } from './ActivityBot';
import { ActivityRun } from './ActivityRun';
import { ActivityTask } from './ActivityTask';
import { APP_EVENTS } from '@/lib/events';
import { cn } from '@/lib/utils';
import { openWebLink } from '@/lib/weblink';
import type { ChatLink } from '@/pages/home/components/links';
import { taskPath } from '@/pages/tasks/path';

// When the list was last closed: bot outcomes after it are new.
const SEEN_KEY = 'activity-seen-at';

// Loaded when first opened: it brings the session log's Markdown renderer with it.
const ActivityDetails = lazy(() => import('./ActivityDetails').then((module) => ({ default: module.ActivityDetails })));

// Background work: ringed while a coding agent, a script or a task runs, and holds requests, sessions, script runs and tasks.
export function ActivityButton(): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { current, workspaces, select } = useSpaces();
	const { sessions, approvals } = useActivity();
	const runs = useRuns();
	const [open, setOpen] = useState(false);
	const board = useBoard(open);
	const tasks = useTasks(open);
	const [reports, setReports] = useState<Awaited<ReturnType<typeof window.tasks.inbox>>>([]);
	const finished = tasks.map((task) => task.runs?.[0]?.at ?? '').join();
	const [shown, setShown] = useState<string>();
	const [seenAt, setSeenAt] = useState(() => localStorage.getItem(SEEN_KEY) ?? '');
	const wasOpen = useRef(false);
	// A sealed workspace's work shows only while it is open, and a deleted one's not at all.
	const visible = (id: string): boolean => id === current || workspaces.some((item) => item.id === id && !item.sealed);
	const listed = sessions.filter((session) => visible(session.workspaceId));
	// What bots ended with or told.
	const bots = board.filter((entry) => entry.kind === 'bot' && visible(entry.workspaceId));
	const unseen = bots.some((entry) => (entry.endedAt ?? '') > seenAt);
	const title = t('activity.title');
	const openLink = (link: ChatLink): void => {
		setOpen(false);
		if (link.kind === 'web') openWebLink(link.url);
		else if (link.kind === 'folder') void window.agent.revealWorkspaceEntry(link.path).catch(() => undefined);
		else if (link.kind === 'file') navigate({ pathname: '/workspace', search: `?${new URLSearchParams({ file: link.path })}` });
	};
	const live = (session: CodingActivitySession): boolean =>
		session.status === 'running' || session.status === 'waiting';
	// Queued sessions first: ending a running one would start the next in its queue.
	const stoppable = [...listed.filter((session) => session.status === 'queued'), ...listed.filter(live)];
	const busy = sessions.some(live) || board.some((entry) => entry.state === 'running');
	const working = sessions.some((session) => session.status === 'running') || board.some((entry) => entry.state === 'running' && entry.kind !== 'script');
	const unread = tasks.flatMap((task) => task.runs ?? []).filter((run) => run.read === false).length;
	// One list, newest first: sessions by their last event while live, runs by start, tasks by last run.
	const items = [
		...listed.map((session) => ({
			at: (live(session) || session.status === 'queued') && session.lastEventAt ? session.lastEventAt : session.startedAt,
			node: (
				<ActivityAgent
					key={`agent:${session.id}`}
					session={session}
					ahead={
						session.waitsFor
							? (listed.find((other) => other.id === session.waitsFor)?.task ?? session.waitsFor)
							: undefined
					}
					onOpenChat={(item) => void openChat(item)}
					onDetails={(item) => {
						setOpen(false);
						setShown(item.id);
					}}
					onOpenLink={session.workspaceId === current ? openLink : undefined}
				/>
			),
		})),
		...runs.filter((run) => visible(run.workspaceId)).map((run) => ({
			at: run.startedAt,
			node: <ActivityRun key={`run:${run.id}`} run={run} onOpenChat={(item) => void openChat(item)} />,
		})),
		...bots.map((entry) => ({
			at: entry.endedAt ?? entry.startedAt,
			node: (
				<ActivityBot
					key={`bot:${entry.endedAt}:${entry.id}:${entry.notice ? 'notice' : entry.state}`}
					entry={entry}
					unseen={(entry.endedAt ?? '') > seenAt}
					foreign={
						entry.workspaceId === current
							? undefined
							: (workspaces.find((item) => item.id === entry.workspaceId)?.name ?? entry.workspaceId)
					}
					onOpenChat={(item) => void openChat(item)}
					onOpenLink={openLink}
				/>
			),
		})),
		...tasks.map((task) => ({
			at: task.lastRun?.at ?? '',
			node: (
				<ActivityTask
					key={`task:${task.id}`}
					task={task}
					report={reports.find((report) => report.taskId === task.id && report.at === task.runs?.[0]?.at)}
					onOpen={(taskId) => {
						setOpen(false);
						navigate(`/settings/tasks/${encodeURIComponent(taskId)}/detail`);
					}}
					onOpenRun={(taskId, sessionId) => {
						setOpen(false);
						navigate(taskPath(taskId, sessionId));
					}}
					onOpenLink={openLink}
				/>
			),
		})),
	].sort((a, b) => b.at.localeCompare(a.at));

	// Reports load again only when a task ends a run, not on every poll.
	useEffect(() => {
		if (!open || !finished.replace(/,/g, '')) return;
		void window.tasks.inbox().then(setReports).catch(() => undefined);
	}, [open, finished]);

	useEffect(() => {
		if (wasOpen.current && !open) {
			const now = new Date().toISOString();
			localStorage.setItem(SEEN_KEY, now);
			setSeenAt(now);
		}
		wasOpen.current = open;
	}, [open]);

	useEffect(() => {
		const show = (): void => setOpen(true);
		const hide = (): void => setOpen(false);
		window.addEventListener(APP_EVENTS.openActivity, show);
		window.addEventListener(APP_EVENTS.openLink, hide);
		return () => {
			window.removeEventListener(APP_EVENTS.openActivity, show);
			window.removeEventListener(APP_EVENTS.openLink, hide);
		};
	}, []);

	const openChat = async (
		session: Pick<CodingActivitySession, 'workspaceId' | 'chatId'>
	): Promise<void> => {
		setOpen(false);
		if (session.workspaceId !== current) {
			const name =
				workspaces.find((item) => item.id === session.workspaceId)?.name ?? session.workspaceId;
			if (
				!(await window.win.confirmSwitch(
					t('activity.switchTitle', { name }),
					t('activity.switchDetail')
				))
			)
				return;
			localStorage.setItem(scoped('chat-session-id', session.workspaceId), session.chatId);
			navigate('/home', { state: { workspace: session.workspaceId } });
			void select(session.workspaceId);
			return;
		}
		navigate('/home', { state: { chat: session.chatId } });
		window.dispatchEvent(new Event(APP_EVENTS.showChat));
	};

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<Tooltip>
				<TooltipTrigger
					render={
						<PopoverTrigger asChild>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								className="relative size-8 rounded-full"
								aria-label={title}
							>
								<Bell />
								{busy && (
									<span
										aria-hidden="true"
										className={cn('pointer-events-none absolute inset-1 rounded-full border-[1.5px]', working ? 'animate-spin border-foreground/15 border-t-foreground/70' : 'border-foreground/40')}
									/>
								)}
								{(approvals.length > 0 || unseen) && (
									<span
										aria-hidden="true"
										className={cn('absolute right-1 top-1 size-2 rounded-full', approvals.length > 0 ? 'bg-amber-500' : 'bg-primary')}
									/>
								)}
							</Button>
						</PopoverTrigger>
					}
				/>
				<TooltipContent side="bottom">{title}</TooltipContent>
			</Tooltip>
			<PopoverContent align="end" className="flex max-h-[75vh] w-[26rem] flex-col p-0">
				<div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b px-3">
					<h2 className="text-sm font-medium">{title}</h2>
					<div className="flex items-center gap-1">
						{tasks.length > 0 && (
							<Button
								type="button"
								variant="ghost"
								size="xs"
								onClick={() => {
									setOpen(false);
									navigate('/settings/tasks/inbox');
								}}
							>
								{t('activity.tasks.reports')}
								{unread > 0 && (
									<Badge variant="secondary">{t('settings.cron.inbox.unreadCount', { count: unread })}</Badge>
								)}
							</Button>
						)}
						{stoppable.length > 0 && (
							<Button
								type="button"
								variant="ghost"
								size="xs"
								onClick={() => {
									for (const session of stoppable) void window.coder.stopActivity(session.id);
								}}
							>
								<Square className="fill-current" />
								{t('activity.stopAll')}
							</Button>
						)}
					</div>
				</div>
				<div className="peer flex min-h-0 flex-col overflow-y-auto p-1.5 empty:p-0">
					{approvals.map((approval) => (
						<div
							key={approval.requestId}
							className="mx-0.5 mb-1 flex flex-col gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2.5"
						>
							<div className="min-w-0 text-sm">
								<p className="break-words">{approval.summary}</p>
								<p className="truncate text-xs text-muted-foreground">
									{[approval.harness, approval.toolName, approval.folder].filter(Boolean).join(' · ')}
								</p>
							</div>
							<div className="flex justify-end gap-2">
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() => void window.coder.respondActivity(approval.requestId, false)}
								>
									{t('activity.deny')}
								</Button>
								<Button
									type="button"
									size="sm"
									onClick={() => void window.coder.respondActivity(approval.requestId, true)}
								>
									{t('activity.allow')}
								</Button>
							</div>
						</div>
					))}
					{items.map((item) => item.node)}
				</div>
				<Empty className="hidden py-10 peer-empty:flex">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<Bell />
						</EmptyMedia>
						<EmptyTitle>{t('activity.empty')}</EmptyTitle>
						<EmptyDescription>{t('activity.emptyDetail')}</EmptyDescription>
					</EmptyHeader>
				</Empty>
			</PopoverContent>
			{shown && (
				<Suspense fallback={null}>
					<ActivityDetails
						session={sessions.find((session) => session.id === shown)}
						onClose={() => setShown(undefined)}
					/>
				</Suspense>
			)}
		</Popover>
	);
}
