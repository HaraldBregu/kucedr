import { useState, type ReactElement, type ReactNode } from 'react';
import { Play, Square, Trash2 } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { Task } from '@/hooks/tasks';
import { cn } from '@/lib/utils';
import { BotRow } from '@/pages/home/bots/Row';
import { BotSection } from '@/pages/home/bots/Section';
import { describeSpend } from '@/pages/settings/pages/tasks/spend';
import TaskForm from './Form';

// The left side of the tasks page for a picked task: its state and its sessions first, then every setting to change in place
// and what it cost, each group folded until opened.
export function TaskDetails({
	task,
	starts,
	state,
	sessions,
	onRun,
	onApprove,
	onDisable,
	onRemove,
}: {
	readonly task: Task;
	readonly starts: string;
	readonly state: string;
	readonly sessions: ReactNode;
	readonly onRun: () => void;
	readonly onApprove: (seen: string) => void;
	readonly onDisable: (disabled: boolean) => void;
	readonly onRemove: () => void;
}): ReactElement {
	const { t, i18n } = useTranslation();
	// The version of the task the settings below show, which is what Approve approves.
	const [seen, setSeen] = useState('');
	const runLabel = task.running ? t('settings.cron.actions.stop') : t('settings.cron.actions.run');

	return (
		<div className="flex flex-col gap-4">
			<header className="px-3">
				<div className="min-w-0 space-y-0.5">
					<h1 className="truncate text-lg font-medium leading-7 text-foreground">{task.name}</h1>
					{task.description && <p className="text-sm text-muted-foreground">{task.description}</p>}
					<p className="text-xs text-muted-foreground">
						{[
							starts,
							task.cronExpression && task.catchUp ? t('settings.cron.form.catchUp') : '',
							task.propose ? t('settings.cron.proposal.label') : '',
							`${t('settings.cron.detail.createdAt')} ${new Date(task.createdAt).toLocaleDateString(i18n.language)}`,
						]
							.filter(Boolean)
							.join(' · ')}
					</p>
				</div>
			</header>
			<BotSection id="task-overview" bare title={t('settings.cron.detail.overview', 'Overview')}>
				<BotRow
					title={
						task.running ? (
							<TextShimmer duration={2}>{state}</TextShimmer>
						) : (
							<span className={cn(task.lastRun?.error && 'text-destructive')}>{state || t('settings.cron.status.active')}</span>
						)
					}
					hint={
						<span className="line-clamp-3">
							{task.pending ? t('settings.cron.detail.pendingDescription') : [
								task.nextRun ? t('activity.tasks.nextRun', { time: new Date(task.nextRun).toLocaleString() }) : '',
								task.lastRun ? t('activity.tasks.lastRun', { time: new Date(task.lastRun.at).toLocaleString() }) : t('activity.tasks.neverRun'),
								task.lastRun?.error ?? '',
								task.held ? t(task.held === 'month' ? 'settings.cron.ceilings.heldMonthBadge' : 'settings.cron.ceilings.heldUnknownBadge') : '',
							]
								.filter(Boolean)
								.join(' · ')}
						</span>
					}
				>
					{task.pending && (
						<Button type="button" size="sm" disabled={!seen} onClick={() => onApprove(seen)}>
							{t('settings.cron.actions.approve')}
						</Button>
					)}
					<Button type="button" variant="outline" size="icon" className="rounded-full" aria-label={runLabel} title={runLabel} disabled={(task.pending || task.disabled) && !task.running} onClick={onRun}>
						{task.running ? <Square className="fill-current" /> : <Play className="fill-current" />}
					</Button>
				</BotRow>
				<BotRow title={t('settings.cron.detail.enabled')} hint={t('settings.cron.detail.enabledDescription')}>
					<Switch aria-label={t('settings.cron.detail.enabled')} checked={!task.disabled} onCheckedChange={(checked) => onDisable(!checked)} />
				</BotRow>
			</BotSection>
			{sessions}
			<TaskForm
				key={task.id}
				id={task.id}
				latest={task}
				spent={<BotRow title={t('settings.cron.ceilings.spent')} hint={describeSpend(task.spend, t, i18n.language)} />}
				onShown={setSeen}
			/>
			<div className="border-t border-border pt-2">
				<BotRow title={<span className="text-destructive">{t('settings.cron.actions.remove')}</span>} onClick={onRemove}>
					<Trash2 className="size-4 shrink-0 text-destructive" aria-hidden="true" />
				</BotRow>
			</div>
		</div>
	);
}
