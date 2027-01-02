import { ArrowUpRight, Link2, MessageSquare } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { formatDuration } from '@/components/prompt-kit/duration';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Task } from '@/hooks/tasks';
import { handleExternalLinkClick } from '@/lib/external-links';
import { describeTriggers } from '@/pages/home/bots/triggers/summary';
import { useTaskBots } from '@/pages/settings/pages/tasks/bots';
import { describeSpend } from '@/pages/settings/pages/tasks/spend';
import { taskStarts } from '@/pages/tasks/starts';
import type { ChatLink } from '@/pages/home/components/links';
import { ActivityRow } from './ActivityRow';
import { Outcome } from './outcome';

type Report = Awaited<ReturnType<typeof window.tasks.inbox>>[number];

const SHOWN_LINKS = 5;

export function ActivityTask({
	task,
	report,
	onOpen,
	onOpenRun,
	onOpenLink,
}: {
	readonly task: Task;
	readonly report?: Report;
	readonly onOpen: (taskId: string) => void;
	readonly onOpenRun: (taskId: string, sessionId: string) => void;
	readonly onOpenLink: (link: ChatLink) => void;
}): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const bots = useTaskBots([task]);
	const failures = (task.runs ?? []).filter((run) => run.error).length;
	const status = task.running ? 'running' : task.lastRun?.error ? 'failed' : 'idle';
	const held = task.held
		? t(task.held === 'month' ? 'settings.cron.ceilings.heldMonthBadge' : 'settings.cron.ceilings.heldUnknownBadge')
		: undefined;
	const run = task.running ? undefined : task.runs?.[0];
	const links = report?.links ?? [];
	return (
		<ActivityRow
			status={status}
			label={status !== 'idle'}
			title={task.name}
			time={task.lastRun?.at}
			meta={[
				describeTriggers(taskStarts(task), bots, t),
				task.lastRun ? '' : t('activity.tasks.neverRun'),
				task.nextRun ? t('activity.tasks.nextRun', { time: new Date(task.nextRun).toLocaleString() }) : '',
				failures ? t('activity.tasks.failures', { count: failures }) : '',
			]
				.filter(Boolean)
				.join(' · ')}
			actions={
				<>
					<Button type="button" variant="ghost" size="icon-xs" aria-label={t('activity.tasks.open')} onClick={() => onOpen(task.id)}>
						<ArrowUpRight />
					</Button>
					{run?.sessionId && (
						<Button
							type="button"
							variant="ghost"
							size="icon-xs"
							aria-label={t('settings.cron.history.openChat')}
							onClick={() => run.sessionId && onOpenRun(task.id, run.sessionId)}
						>
							<MessageSquare />
						</Button>
					)}
				</>
			}
			brief={
				<>
					{task.lastRun?.error && <p className="line-clamp-2 text-xs break-words text-destructive">{task.lastRun.error}</p>}
					{run && report?.report && (
						<p className="line-clamp-4 text-xs leading-5 whitespace-pre-wrap break-words text-foreground/90">
							{report.report
								.replace(/\[([^\][]+)\]\([^()\s]+\)/g, '$1')
								.replace(/\*\*/g, '')
								.replace(/\n{2,}/g, '\n')}
						</p>
					)}
					{run && links.length > 0 && (
						<ul className="mt-0.5 flex min-w-0 flex-col gap-0.5">
							{links.slice(0, SHOWN_LINKS).map((link) => (
								<li key={link.url} className="min-w-0">
									<a
										href={link.url}
										title={link.url}
										className="flex min-w-0 items-center gap-1.5 rounded-sm text-xs text-foreground outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
										onClick={handleExternalLinkClick}
									>
										<Link2 aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
										<span className="truncate">{link.title ?? link.url.replace(/^https?:\/\//, '')}</span>
									</a>
								</li>
							))}
							{links.length > SHOWN_LINKS && (
								<li className="text-xs text-muted-foreground">
									{t('activity.tasks.moreLinks', { count: links.length - SHOWN_LINKS })}
								</li>
							)}
						</ul>
					)}
				</>
			}
			details={run?.sessionId && <Outcome session={run.sessionId} note={run.error} failed onOpen={onOpenLink} />}
		>
			{(task.pending || task.disabled || held) && (
				<div className="mt-1 flex flex-wrap gap-1">
					{task.pending && <Badge variant="outline">{t('settings.cron.status.pending')}</Badge>}
					{task.disabled && <Badge variant="outline">{t('settings.cron.status.disabled')}</Badge>}
					{held && <Badge variant="outline">{held}</Badge>}
				</div>
			)}
			{run && (
				<p className="text-xs text-muted-foreground">
					{[
						run.stopped
							? t(run.stopped === 'month' ? 'settings.cron.inbox.stoppedMonth' : 'settings.cron.inbox.stopped')
							: run.cancelled
								? t('settings.cron.history.stopped')
								: '',
						run.durationMs === undefined ? '' : t('settings.cron.inbox.took', { duration: formatDuration(run.durationMs) }),
						run.usage ? describeSpend(run.usage, t, i18n.language) : '',
					]
						.filter(Boolean)
						.join(' · ')}
				</p>
			)}
		</ActivityRow>
	);
}
