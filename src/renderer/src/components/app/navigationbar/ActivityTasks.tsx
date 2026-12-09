import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { describeSchedule } from '@/pages/settings/pages/tasks/schedule';
import { ActivityStatus } from './ActivityStatus';

type Task = Awaited<ReturnType<typeof window.tasks.status>>[number];

export function ActivityTasks({
	onOpen,
	onReports,
}: {
	readonly onOpen: (taskId: string) => void;
	readonly onReports: () => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [tasks, setTasks] = useState<Task[]>([]);

	useEffect(() => {
		const load = (): void => void window.tasks.status().then(setTasks).catch(() => undefined);
		load();
		const timer = window.setInterval(load, 2000);
		return () => window.clearInterval(timer);
	}, []);

	if (tasks.length === 0) return <p className="px-2 py-3 text-sm text-muted-foreground">{t('activity.tasks.empty')}</p>;
	const unread = tasks.flatMap((task) => task.runs ?? []).filter((run) => run.read === false).length;
	return (
		<div className="flex flex-col gap-2">
			<Button type="button" variant="outline" size="sm" className="self-start" onClick={onReports}>
				{t('activity.tasks.reports')}
				{unread > 0 && <Badge>{t('settings.cron.inbox.unreadCount', { count: unread })}</Badge>}
			</Button>
			{tasks.map((task) => {
				const failures = (task.runs ?? []).filter((run) => run.error).length;
				const status = task.running ? 'running' : task.lastRun?.error ? 'failed' : 'idle';
				return (
					<div key={task.id} className="flex min-w-0 gap-3 rounded-lg border bg-card px-3 py-3 text-sm">
						<div className="pt-0.5">
							<ActivityStatus status={status} />
						</div>
						<div className="flex min-w-0 flex-1 flex-col gap-1.5">
							<p className="line-clamp-2 font-medium break-words">{task.name}</p>
							<div className="flex flex-wrap items-center gap-1.5 text-xs">
								{status !== 'idle' && (
									<Badge variant={status === 'failed' ? 'destructive' : 'outline'}>
										{t(`activity.status.${status}`)}
									</Badge>
								)}
								{task.disarmed ? (
									<Badge variant="destructive">{t('settings.cron.ceilings.disarmedBadge')}</Badge>
								) : (
									!task.enabled && <Badge variant="outline">{t('settings.cron.status.disabled')}</Badge>
								)}
								{task.held && (
									<Badge variant="outline">
										{t(
											task.held === 'month'
												? 'settings.cron.ceilings.heldMonthBadge'
												: 'settings.cron.ceilings.heldUnknownBadge'
										)}
									</Badge>
								)}
								<span className="text-muted-foreground">{describeSchedule(task.cronExpression, t)}</span>
							</div>
							<p className="text-xs text-muted-foreground">
								{[
									task.lastRun
										? t('activity.tasks.lastRun', { time: new Date(task.lastRun.at).toLocaleString() })
										: t('activity.tasks.neverRun'),
									task.nextRun
										? t('activity.tasks.nextRun', { time: new Date(task.nextRun).toLocaleString() })
										: '',
									failures ? t('activity.tasks.failures', { count: failures }) : '',
								]
									.filter(Boolean)
									.join(' · ')}
							</p>
							{task.lastRun?.error && (
								<p className="line-clamp-2 text-xs break-words text-destructive">{task.lastRun.error}</p>
							)}
							<div className="mt-1 flex gap-2">
								<Button type="button" variant="outline" size="sm" onClick={() => onOpen(task.id)}>
									{t('activity.tasks.open')}
								</Button>
							</div>
						</div>
					</div>
				);
			})}
		</div>
	);
}
