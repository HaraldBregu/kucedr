import type { ReactElement } from 'react';
import { ChevronRight, Play, Square, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { Task } from '@/hooks/tasks';
import { cn } from '@/lib/utils';
import { SettingsPanel, SettingsRow, SettingsSection } from '@/pages/settings/components';
import { describeCost } from '@/pages/settings/pages/tasks/cost';
import { describeSpend } from '@/pages/settings/pages/tasks/spend';
import { TASK_TOOLS } from '@/pages/settings/pages/tasks/tools';

// The left side of the tasks page for a picked task: how it runs and what it does.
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
	const navigate = useNavigate();
	const runLabel = task.running ? t('settings.cron.actions.stop') : t('settings.cron.actions.run');
	const tools =
		task.toolsAllow === undefined
			? t('settings.cron.detail.allTools')
			: task.toolsAllow.length === 0
				? t('settings.cron.detail.noTools')
				: task.toolsAllow
						.map((id) => {
							const name = TASK_TOOLS.find((tool) => tool.id === id)?.name;
							return name ? t(`agentTools.names.${name}`, { defaultValue: name }) : id;
						})
						.join(', ');
	const rows = [
		{ title: t('bots.starts'), hint: starts },
		{ title: t('settings.cron.form.model'), hint: task.model?.modelId ?? t('settings.cron.form.modelDefault') },
		{ title: t('settings.cron.form.tools'), hint: tools },
		{
			title: t('settings.cron.ceilings.runTokens'),
			hint:
				task.ceilings?.runTokens === undefined
					? t('settings.cron.ceilings.none')
					: t('settings.cron.spend.tokens', { tokens: task.ceilings.runTokens.toLocaleString(i18n.language) }),
		},
		{
			title: t('settings.cron.ceilings.monthCost'),
			hint: task.ceilings?.monthMicros === undefined ? t('settings.cron.ceilings.none') : describeCost(task.ceilings.monthMicros, i18n.language),
		},
		{ title: t('settings.cron.ceilings.spent'), hint: describeSpend(task.spend, t, i18n.language) },
	];

	return (
		<>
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
				</SettingsPanel>
			</SettingsSection>
			<SettingsSection title={t('settings.cron.details.prompt')}>
				<SettingsPanel>
					<p className="px-4 py-3 text-sm whitespace-pre-wrap wrap-anywhere">{task.prompt}</p>
				</SettingsPanel>
			</SettingsSection>
			<SettingsSection title={t('settings.cron.detailsTitle')}>
				<SettingsPanel>
					{rows.map((row) => (
						<SettingsRow key={row.title} title={row.title} description={<span className="wrap-anywhere">{row.hint}</span>} />
					))}
				</SettingsPanel>
			</SettingsSection>
			<SettingsPanel>
				<SettingsRow
					title={t('settings.cron.form.editTitle')}
					actions={<ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
					onClick={() => navigate(`/tasks/${encodeURIComponent(task.id)}/edit`)}
				/>
				<SettingsRow
					title={<span className="text-destructive">{t('settings.cron.actions.remove')}</span>}
					actions={<Trash2 className="size-4 shrink-0 text-destructive" aria-hidden="true" />}
					onClick={onRemove}
				/>
			</SettingsPanel>
		</>
	);
}
