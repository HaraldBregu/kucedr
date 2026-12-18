import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import {
	AlertTriangle,
	BrainCircuit,
	ChevronRight,
	History,
	Inbox,
	ListChecks,
	Plus,
	Wrench,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Item, ItemContent, ItemTitle } from '@/components/ui/item';
import { Switch } from '@/components/ui/switch';
import {
	SettingsEmptyState,
	SettingsLoadingRows,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../components';
import { ModelProviderConfiguration } from '../../components/model-configuration';
import { useTaskModel } from './model';
import { describeSchedule } from './schedule';
import { describeSpend } from './spend';

type Task = Awaited<ReturnType<typeof window.tasks.status>>[number];

const TasksPage: React.FC = () => {
	const { t, i18n } = useTranslation();
	const navigate = useNavigate();
	const [tasks, setTasks] = useState<Task[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	const [togglingTaskId, setTogglingTaskId] = useState<string | null>(null);
	const taskModel = useTaskModel();

	const unread = tasks.flatMap((task) => task.runs ?? []).filter((run) => run.read === false).length;
	useEffect(() => {
		let mounted = true;
		void window.tasks
			.status()
			.then((list) => {
				if (!mounted) return;
				setTasks(list);
			})
			.catch((err: unknown) => {
				if (mounted) setError(err instanceof Error ? err.message : String(err));
			})
			.finally(() => {
				if (mounted) setLoading(false);
			});
		return () => {
			mounted = false;
		};
	}, []);

	const handleTaskEnabledChange = async (taskId: string, enabled: boolean): Promise<void> => {
		setTogglingTaskId(taskId);
		setError(null);
		try {
			await window.tasks.setEnabled(taskId, enabled);
			setTasks(await window.tasks.status());
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		} finally {
			setTogglingTaskId(null);
		}
	};

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.tabs.taskScheduler')}
				description={t('settings.cron.description')}
			/>

			<SettingsPanel>
				<ModelProviderConfiguration
					configState={taskModel.configState}
					idPrefix="task-runtime"
					triggerTitle={t('settings.modelServices.llmModel')}
					description={t('settings.modelServices.modelDescription')}
					showInlineError
					icon={BrainCircuit}
					showSelectedModel
					buttonDropdown
					onOpen={() => navigate('/settings/tasks/llm')}
					onChange={(providerId, modelId) => void taskModel.handleChange(providerId, modelId)}
				/>
			</SettingsPanel>

			{error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{error}
				</SettingsNotice>
			)}

			<SettingsPanel>
				<Link to="/settings/tasks/tools" className="block hover:bg-muted/40">
					<SettingsRow
						title={t('settings.modelServices.tools')}
						description={t('settings.modelServices.toolsDescription')}
						media={<Wrench className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
						className="grid-cols-[minmax(0,1fr)_auto] after:hidden"
						actionClassName="w-auto justify-end"
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</Link>
			</SettingsPanel>

			<SettingsPanel>
				<Link to="/settings/tasks/history" className="block hover:bg-muted/40">
					<SettingsRow
						title={t('settings.cron.history.pageTitle')}
						description={t('settings.cron.history.pageDescription')}
						media={<History className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
						className="grid-cols-[minmax(0,1fr)_auto]"
						actionClassName="w-auto justify-end"
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</Link>
				<Link to="/settings/tasks/inbox" className="block hover:bg-muted/40">
					<SettingsRow
						title={t('settings.cron.inbox.pageTitle')}
						description={t('settings.cron.inbox.pageDescription')}
						media={<Inbox className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
						className="grid-cols-[minmax(0,1fr)_auto] after:hidden"
						actionClassName="w-auto justify-end"
						actions={
							<>
								{unread > 0 && <Badge>{t('settings.cron.inbox.unreadCount', { count: unread })}</Badge>}
								<ChevronRight className="size-4 text-muted-foreground" />
							</>
						}
					/>
				</Link>
			</SettingsPanel>

			<SettingsSection
				title={t('settings.cron.schedulesTitle')}
				description={t('settings.cron.schedulesDescription')}
				action={
					<Button variant="outline" size="sm" onClick={() => navigate('/settings/tasks/new')}>
						<Plus className="size-3" />
						{t('settings.cron.form.newTitle')}
					</Button>
				}
			>
				<SettingsPanel>
					{loading ? (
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
								onClick={(event) => {
									if (
										event.target instanceof Element &&
										event.target.closest('[data-slot="switch"]')
									) {
										return;
									}
									navigate(`/settings/tasks/${encodeURIComponent(task.id)}/detail`);
								}}
								onKeyDown={(event) => {
									if (event.key === 'Enter' || event.key === ' ') {
										event.preventDefault();
										navigate(`/settings/tasks/${encodeURIComponent(task.id)}/detail`);
									}
								}}
							>
								<ItemContent className="min-w-0 flex-1 flex-col items-start gap-1">
									<div className="flex w-full min-w-0 items-center gap-3">
										<ItemTitle className="min-w-0 max-w-full flex-1 truncate">
											{task.name}
										</ItemTitle>
										<div className="ml-auto flex shrink-0 items-center gap-3">
											{task.disarmed ? (
												<Badge variant="destructive">{t('settings.cron.ceilings.disarmedBadge')}</Badge>
											) : (
												task.lastRun?.error && (
													<Badge variant="destructive">{t('settings.cron.status.failed')}</Badge>
												)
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
											<span className="max-w-[45%] truncate text-right text-xs text-muted-foreground sm:max-w-none">
												{describeSchedule(task.cronExpression, t)}
											</span>
											<div
												onClick={(event) => event.stopPropagation()}
												onKeyDown={(event) => event.stopPropagation()}
											>
												<Switch
													checked={task.enabled}
													disabled={togglingTaskId === task.id}
													aria-label={`${task.enabled ? t('settings.cron.actions.disable') : t('settings.cron.actions.enable')} ${task.name}`}
													onCheckedChange={(enabled) =>
														void handleTaskEnabledChange(task.id, enabled)
													}
												/>
											</div>
										</div>
									</div>
									<p className="line-clamp-2 max-w-full text-xs leading-4 text-muted-foreground">
										{task.description || task.prompt}
									</p>
									{(task.toolsAllow ?? []).length === 0 && (
										<p className="flex items-center gap-1 text-xs leading-4 text-muted-foreground">
											<AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
											{t('settings.cron.noTools')}
										</p>
									)}
									{(task.spend.tokens > 0 || task.spend.unknownCalls > 0) && (
										<p className="text-xs leading-4 text-muted-foreground">
											{t('settings.cron.spend.thisMonth', {
												spend: describeSpend(task.spend, t, i18n.language),
											})}
										</p>
									)}
								</ItemContent>
							</Item>
						))
					)}
				</SettingsPanel>
			</SettingsSection>
		</SettingsPageShell>
	);
};

export default TasksPage;
