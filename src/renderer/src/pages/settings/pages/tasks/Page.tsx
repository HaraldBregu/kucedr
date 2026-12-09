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
	ShieldCheck,
	Wrench,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Item, ItemContent, ItemTitle } from '@/components/ui/item';
import { Switch } from '@/components/ui/switch';
import { ModelOptions } from '@/components/model-options';
import { exclusive } from '@/lib/exclusive';
import { modelsFor, providerIdsFor, providerModels, providers } from '@/lib/providers';
import type { ProviderModelGroup } from '../../../start/setupTypes';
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
import { describeSchedule } from './schedule';
import { describeSpend } from './spend';

type Task = Awaited<ReturnType<typeof window.tasks.status>>[number];

function taskModelGroups(): ProviderModelGroup[] {
	return providerIdsFor('llm').flatMap((providerId) => {
		const provider = providers().find((item) => item.id === providerId);
		const models = providerModels(providerId, 'llm');
		return provider && models.length > 0 ? [{ provider, models }] : [];
	});
}

const TasksPage: React.FC = () => {
	const { t, i18n } = useTranslation();
	const navigate = useNavigate();
	const [tasks, setTasks] = useState<Task[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	const [providerId, setProviderId] = useState('');
	const [modelId, setModelId] = useState('');
	const [saving, setSaving] = useState(false);
	const [saved, setSaved] = useState(false);
	const [runtimeError, setRuntimeError] = useState<string | null>(null);
	const [togglingTaskId, setTogglingTaskId] = useState<string | null>(null);
	const [modelOptions, setModelOptions] = useState<Record<string, unknown>>({});

	const unread = tasks.flatMap((task) => task.runs ?? []).filter((run) => run.read === false).length;
	const modelGroups = taskModelGroups();
	const model = modelsFor('llm').find(
		(item) => item.provider.id === providerId && item.id === modelId
	);
	const inputs = model?.metadata?.documentationStatus === 'verified' ? model.metadata.inputs : {};

	useEffect(() => {
		let mounted = true;
		void Promise.all([window.tasks.status(), window.tasks.getRuntime()])
			.then(([list, runtime]) => {
				if (!mounted) return;
				setTasks(list);
				const groups = taskModelGroups();
				const group = groups.find((item) => item.provider.id === runtime?.providerId) ?? groups[0];
				const model =
					group?.models.find((item) => item.id === runtime?.modelId) ?? group?.models[0];
				setProviderId(group?.provider.id ?? '');
				setModelId(model?.id ?? '');
				setModelOptions(runtime?.options ?? {});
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

	const handleChange = async (nextProviderId: string, nextModelId: string): Promise<void> => {
		setProviderId(nextProviderId);
		setModelId(nextModelId);
		setModelOptions({});
		setSaving(true);
		setSaved(false);
		setRuntimeError(null);
		try {
			await window.tasks.setRuntime(nextProviderId, nextModelId, {});
			setSaved(true);
		} catch (err) {
			setRuntimeError(
				err instanceof Error ? err.message : t('settings.cron.runtime.errors.saveFailed')
			);
		} finally {
			setSaving(false);
		}
	};

	const saveModelOptions = (next: Record<string, unknown>): void => {
		setModelOptions(next);
		void window.tasks.setRuntime(providerId, modelId, next);
	};

	const updateModelOption = (path: readonly string[], value: unknown): void => {
		saveModelOptions(exclusive(
			modelOptions,
			path,
			value,
			model?.metadata?.inputs[path[0]] ?? providers().find((item) => item.id === providerId)?.discoveryInputs?.[path[0]]
		));
	};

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
					configState={{
						providers: modelGroups.map((group) => group.provider),
						modelGroups,
						providerId,
						modelId,
						loading,
						loadingModels: false,
						saving,
						saved,
						error: runtimeError,
					}}
					idPrefix="task-runtime"
					triggerTitle={t('settings.modelServices.llmModel')}
					description={t('settings.modelServices.modelDescription')}
					showInlineError
					showIcon
					icon={BrainCircuit}
					showFieldLabel={false}
					grouped
					showSelectedModel
					buttonDropdown
					showContentSeparator={false}
					onChange={(nextProviderId, nextModelId) => void handleChange(nextProviderId, nextModelId)}
				>
					<ModelOptions
						key={`${providerId}:${modelId}`}
						inputs={inputs}
						values={modelOptions}
						inlineAdvanced
						onChange={updateModelOption}
					/>
				</ModelProviderConfiguration>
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
						className="grid-cols-[minmax(0,1fr)_auto]"
						actionClassName="w-auto justify-end"
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</Link>
				<Link to="/settings/agent/permissions" className="block hover:bg-muted/40">
					<SettingsRow
						title={t('settings.tabs.permissions')}
						description={t('settings.overview.descriptions.permissions')}
						media={
							<ShieldCheck className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
						}
						className="grid-cols-[minmax(0,1fr)_auto] border-b-0"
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
						className="grid-cols-[minmax(0,1fr)_auto] border-b-0"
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
