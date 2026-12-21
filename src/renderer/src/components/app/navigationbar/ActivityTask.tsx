import { ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Task } from '@/hooks/tasks';
import { describeSchedule } from '@/pages/settings/pages/tasks/schedule';
import { ActivityRow } from './ActivityRow';

export function ActivityTask({
	task,
	onOpen,
}: {
	readonly task: Task;
	readonly onOpen: (taskId: string) => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const failures = (task.runs ?? []).filter((run) => run.error).length;
	const status = task.running ? 'running' : task.lastRun?.error ? 'failed' : 'idle';
	const held = task.held
		? t(task.held === 'month' ? 'settings.cron.ceilings.heldMonthBadge' : 'settings.cron.ceilings.heldUnknownBadge')
		: undefined;
	return (
		<ActivityRow
			status={status}
			label={status !== 'idle'}
			title={task.name}
			time={task.lastRun?.at}
			meta={[
				describeSchedule(task.cronExpression, t),
				task.lastRun ? '' : t('activity.tasks.neverRun'),
				task.nextRun ? t('activity.tasks.nextRun', { time: new Date(task.nextRun).toLocaleString() }) : '',
				failures ? t('activity.tasks.failures', { count: failures }) : '',
			]
				.filter(Boolean)
				.join(' · ')}
			actions={
				<Button type="button" variant="ghost" size="icon-xs" aria-label={t('activity.tasks.open')} onClick={() => onOpen(task.id)}>
					<ArrowUpRight />
				</Button>
			}
		>
			{(task.disarmed || !task.enabled || held) && (
				<div className="mt-1 flex flex-wrap gap-1">
					{task.disarmed ? (
						<Badge variant="destructive">{t('settings.cron.ceilings.disarmedBadge')}</Badge>
					) : (
						!task.enabled && <Badge variant="outline">{t('settings.cron.status.disabled')}</Badge>
					)}
					{held && <Badge variant="outline">{held}</Badge>}
				</div>
			)}
			{task.lastRun?.error && <p className="line-clamp-2 text-xs break-words text-destructive">{task.lastRun.error}</p>}
		</ActivityRow>
	);
}
