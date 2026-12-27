import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ListChecks, LoaderCircle, Play, Plus, Square, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { Item, ItemContent, ItemTitle } from '@/components/ui/item';
import { Switch } from '@/components/ui/switch';
import type { Task } from '@/hooks/tasks';
import {
	SettingsEmptyState,
	SettingsLoadingRows,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
} from '@/pages/settings/components';
import { describeSchedule } from '@/pages/settings/pages/tasks/schedule';

const TasksPage: React.FC = () => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { confirm, dialog } = useConfirmation();
	const [tasks, setTasks] = useState<Task[]>();
	const [error, setError] = useState('');
	const [busy, setBusy] = useState<string>();

	const load = useCallback((): Promise<void> => window.tasks.status().then(setTasks), []);
	useEffect(() => {
		const poll = (): void =>
			void load().catch((caught: unknown) => {
				setTasks((current) => current ?? []);
				setError(caught instanceof Error ? caught.message : String(caught));
			});
		poll();
		const timer = window.setInterval(poll, 2000);
		return () => window.clearInterval(timer);
	}, [load]);

	const act = async (taskId: string, action: () => Promise<unknown>): Promise<void> => {
		setBusy(taskId);
		setError('');
		try {
			await action();
			await load();
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
		} finally {
			setBusy(undefined);
		}
	};
	const remove = async (task: Task): Promise<void> => {
		if (!(await confirm({ title: task.name, description: t('settings.cron.actions.confirmRemove', { id: task.id }) }))) return;
		await act(task.id, () => window.tasks.delete(task.id));
	};
	const open = (taskId: string): void => {
		navigate(`/settings/tasks/${encodeURIComponent(taskId)}/detail`);
	};

	return (
		<SettingsPageShell>
			{dialog}
			<SettingsPageHeader
				title={t('navigationBar.backgroundTasks', 'Background tasks')}
				description={t('navigationBar.backgroundTasksDescription')}
				action={
					<Button variant="outline" size="sm" onClick={() => navigate('/settings/tasks/new')}>
						<Plus className="size-3" />
						{t('settings.cron.form.newTitle')}
					</Button>
				}
			/>

			{error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{error}
				</SettingsNotice>
			)}

			<SettingsPanel>
				{!tasks ? (
					<SettingsLoadingRows rows={2} />
				) : tasks.length === 0 ? (
					<SettingsEmptyState
						icon={ListChecks}
						title={t('settings.cron.emptyTitle')}
						description={t('settings.cron.emptyDescription')}
					/>
				) : (
					tasks.map((task) => (
						<Item
							key={task.id}
							role="button"
							tabIndex={0}
							variant="outline"
							size="md"
							aria-label={task.name}
							className="cursor-pointer border-b border-border/60 px-5 py-4 hover:bg-muted/40 last:border-b-0"
							onClick={() => open(task.id)}
							onKeyDown={(event) => {
								if (event.key === 'Enter' || event.key === ' ') {
									event.preventDefault();
									open(task.id);
								}
							}}
						>
							<ItemContent className="min-w-0 flex-1 flex-col items-start gap-1">
								<div className="flex w-full min-w-0 items-center gap-3">
									<ItemTitle className="min-w-0 max-w-full flex-1 truncate">{task.name}</ItemTitle>
									{task.running ? (
										<Badge variant="secondary">
											<LoaderCircle className="animate-spin" />
											{t('settings.cron.actions.running')}
										</Badge>
									) : task.disarmed ? (
										<Badge variant="destructive">{t('settings.cron.ceilings.disarmedBadge')}</Badge>
									) : (
										task.lastRun?.error && <Badge variant="destructive">{t('settings.cron.status.failed')}</Badge>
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
									<div
										className="flex shrink-0 items-center gap-1"
										onClick={(event) => event.stopPropagation()}
										onKeyDown={(event) => event.stopPropagation()}
									>
										{task.running ? (
											<Button
												type="button"
												variant="ghost"
												size="icon-sm"
												aria-label={`${t('settings.cron.actions.stop')} ${task.name}`}
												title={t('settings.cron.actions.stop')}
												onClick={() => void act(task.id, () => window.tasks.stop(task.id))}
											>
												<Square className="size-3.5" />
											</Button>
										) : (
											<Button
												type="button"
												variant="ghost"
												size="icon-sm"
												disabled={busy === task.id}
												aria-label={`${t('settings.cron.actions.run')} ${task.name}`}
												title={t('settings.cron.actions.run')}
												onClick={() => void act(task.id, () => window.tasks.runNow(task.id))}
											>
												<Play className="size-3.5" />
											</Button>
										)}
										<Button
											type="button"
											variant="ghost"
											size="icon-sm"
											disabled={task.running || busy === task.id}
											aria-label={`${t('settings.cron.actions.remove')} ${task.name}`}
											title={t('settings.cron.actions.remove')}
											onClick={() => void remove(task)}
										>
											<Trash2 className="size-3.5" />
										</Button>
										<Switch
											className="ml-2"
											checked={task.enabled}
											disabled={busy === task.id}
											aria-label={`${task.enabled ? t('settings.cron.actions.disable') : t('settings.cron.actions.enable')} ${task.name}`}
											onCheckedChange={(enabled) => void act(task.id, () => window.tasks.setEnabled(task.id, enabled))}
										/>
									</div>
								</div>
								<p className="line-clamp-2 max-w-full text-xs leading-4 text-muted-foreground">
									{task.description || task.prompt}
								</p>
								<p className="text-xs leading-4 text-muted-foreground">
									{[
										describeSchedule(task.cronExpression, t),
										task.nextRun ? t('activity.tasks.nextRun', { time: new Date(task.nextRun).toLocaleString() }) : '',
										task.lastRun
											? t('activity.tasks.lastRun', { time: new Date(task.lastRun.at).toLocaleString() })
											: t('activity.tasks.neverRun'),
									]
										.filter(Boolean)
										.join(' · ')}
								</p>
								{task.toolsAllow?.length === 0 && (
									<p className="flex items-center gap-1 text-xs leading-4 text-muted-foreground">
										<AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
										{t('settings.cron.noTools')}
									</p>
								)}
							</ItemContent>
						</Item>
					))
				)}
			</SettingsPanel>
		</SettingsPageShell>
	);
};

export default TasksPage;
