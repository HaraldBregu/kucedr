import type { ReactElement } from 'react';
import { Play, Square, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { Task } from '@/hooks/tasks';
import { cn } from '@/lib/utils';
import { SettingsPanel, SettingsRow, SettingsSection } from '@/pages/settings/components';
import { describeSpend } from '@/pages/settings/pages/tasks/spend';
import TaskForm from './Form';

// The left side of the tasks page for a picked task: its state, every setting to change in place, and what it cost.
export function TaskDetails({
	task,
	starts,
	state,
	onRun,
	onEnable,
	onRemove,
}: {
	readonly task: Task;
	readonly starts: string;
	readonly state: string;
	readonly onRun: () => void;
	readonly onEnable: (enabled: boolean) => void;
	readonly onRemove: () => void;
}): ReactElement {
	const { t, i18n } = useTranslation();
	const runLabel = task.running ? t('settings.cron.actions.stop') : t('settings.cron.actions.run');

	return (
		<>
			<header className="px-3">
				<div className="min-w-0 space-y-0.5">
					<h1 className="truncate text-lg font-medium leading-7 text-foreground">{task.name}</h1>
					{task.description && <p className="text-sm text-muted-foreground">{task.description}</p>}
					<p className="text-xs text-muted-foreground">
						{[starts, `${t('settings.cron.detail.createdAt')} ${new Date(task.createdAt).toLocaleDateString(i18n.language)}`].join(' · ')}
					</p>
				</div>
			</header>
			<SettingsSection title={t('settings.cron.detail.status')}>
				<SettingsPanel>
					<SettingsRow
						title={
							task.running ? (
								<TextShimmer duration={2}>{state}</TextShimmer>
							) : (
								<span className={cn((task.lastRun?.error || task.disarmed) && 'text-destructive')}>{state || t('settings.cron.status.active')}</span>
							)
						}
						description={
							<span className="line-clamp-3">
								{[
									task.nextRun ? t('activity.tasks.nextRun', { time: new Date(task.nextRun).toLocaleString() }) : '',
									task.lastRun ? t('activity.tasks.lastRun', { time: new Date(task.lastRun.at).toLocaleString() }) : t('activity.tasks.neverRun'),
									task.lastRun?.error ?? '',
									task.held ? t(task.held === 'month' ? 'settings.cron.ceilings.heldMonthBadge' : 'settings.cron.ceilings.heldUnknownBadge') : '',
								]
									.filter(Boolean)
									.join(' · ')}
							</span>
						}
						actions={
							<Button type="button" variant="outline" size="icon" className="rounded-full" aria-label={runLabel} title={runLabel} onClick={onRun}>
								{task.running ? <Square className="fill-current" /> : <Play className="fill-current" />}
							</Button>
						}
					/>
					<SettingsRow
						title={t('settings.cron.detail.enabled')}
						description={t('settings.cron.detail.enabledDescription')}
						actions={<Switch checked={task.enabled} aria-label={t('settings.cron.detail.enabled')} onCheckedChange={onEnable} />}
					/>
					<SettingsRow title={t('settings.cron.ceilings.spent')} description={describeSpend(task.spend, t, i18n.language)} />
				</SettingsPanel>
			</SettingsSection>
			<TaskForm key={task.id} id={task.id} />
			<SettingsPanel>
				<SettingsRow
					title={<span className="text-destructive">{t('settings.cron.actions.remove')}</span>}
					actions={<Trash2 className="size-4 shrink-0 text-destructive" aria-hidden="true" />}
					onClick={onRemove}
				/>
			</SettingsPanel>
		</>
	);
}
