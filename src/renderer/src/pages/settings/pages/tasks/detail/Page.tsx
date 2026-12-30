import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, FolderOpen, History, ListChecks, LoaderCircle, MessageSquare, Trash2 } from '@kucedr/icons';
import { useChatSession } from '@/contexts/chat-session';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { Card } from '@/components/ui/card';
import { Item, ItemActions, ItemContent, ItemTitle } from '@/components/ui/item';
import {
	SettingsEmptyState,
	SettingsLoadingRows,
	SettingsPanel,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsSection,
} from '../../../components';
import { useTaskBots } from '../bots';
import { describeCost } from '../cost';
import { describeSpend } from '../spend';
import { ORDERED_AGENT_TOOL_GROUPS } from '../../assistant/tools/groups';
import { APP_EVENTS } from '@/lib/events';
import { describeTrigger } from '@/pages/home/bots/triggers/describe';
import { forgetDraft } from '@/pages/home/draft/forget';
import { taskSettings } from '@/pages/tasks/settings';
import { taskStart } from '@/pages/tasks/start';

type Task = Awaited<ReturnType<typeof window.tasks.status>>[number];
type TaskHistory = Awaited<ReturnType<typeof window.tasks.history>>;

const TOOL_NAMES = new Map(
	ORDERED_AGENT_TOOL_GROUPS.flatMap((group) => group.tools.map(([name, id]) => [id, name] as const))
);

const TaskDetailsPage: React.FC = () => {
	const { t, i18n } = useTranslation();
	const { confirm, dialog } = useConfirmation();
	const navigate = useNavigate();
	const chat = useChatSession();
	const { taskId } = useParams<{ taskId: string }>();
	const decodedTaskId = decodeURIComponent(taskId ?? '');
	const [tasks, setTasks] = useState<Task[]>([]);
	const task = tasks.find((item) => item.id === decodedTaskId);
	const bots = useTaskBots(tasks);
	const [history, setHistory] = useState<TaskHistory>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [running, setRunning] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [deletingHistoryId, setDeletingHistoryId] = useState<string | null>(null);
	const [approving, setApproving] = useState(false);
	const [openingSessionId, setOpeningSessionId] = useState<string | null>(null);

	useEffect(() => {
		let mounted = true;

		void Promise.all([window.tasks.status(), window.tasks.history(decodedTaskId)])
			.then(([found, taskHistory]) => {
				if (mounted) {
					setTasks(found);
					setHistory(taskHistory);
				}
			})
			.catch((caught: unknown) => {
				if (mounted) setError(caught instanceof Error ? caught.message : String(caught));
			})
			.finally(() => {
				if (mounted) setLoading(false);
			});

		return () => {
			mounted = false;
		};
	}, [decodedTaskId, running]);

	useEffect(() => {
		let mounted = true;
		const poll = (): void => {
			void window.tasks
				.status()
				.then((found) => {
					if (!mounted) return;
					setTasks(found);
					setRunning(found.find((item) => item.id === decodedTaskId)?.running ?? false);
				})
				.catch(() => undefined);
		};
		poll();
		const timer = window.setInterval(poll, 2000);
		return () => {
			mounted = false;
			window.clearInterval(timer);
		};
	}, [decodedTaskId]);

	if (loading) {
		return (
			<SettingsPageShell>
				<SettingsPageHeader title={t('settings.cron.detailsTitle')} />
				<SettingsPanel>
					<SettingsLoadingRows rows={4} />
				</SettingsPanel>
			</SettingsPageShell>
		);
	}

	if (!task) {
		return (
			<SettingsPageShell>
				<SettingsPageHeader title={t('settings.cron.detailsTitle')} />
				{error && (
					<SettingsNotice variant="destructive" icon={AlertTriangle}>
						{error}
					</SettingsNotice>
				)}
				<Card size="sm" className="gap-0! p-0!">
					<SettingsEmptyState
						icon={ListChecks}
						title={t('settings.cron.notFoundTitle')}
						description={t('settings.cron.notFoundDescription')}
						className="min-h-28"
					/>
				</Card>
			</SettingsPageShell>
		);
	}

	const runNow = async (): Promise<void> => {
		setRunning(true);
		setError(null);
		try {
			await window.tasks.runNow(task.id);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
			setRunning(false);
		}
	};
	const stop = async (): Promise<void> => {
		setError(null);
		try {
			await window.tasks.stop(task.id);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
		}
	};
	const deleteTask = async (): Promise<void> => {
		if (!(await confirm({ title: task.name, description: t('settings.cron.actions.confirmRemove', { id: task.id }) }))) return;
		setDeleting(true);
		setError(null);
		try {
			await window.tasks.delete(task.id);
			navigate('/settings/tasks');
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
			setDeleting(false);
		}
	};
	const approve = async (): Promise<void> => {
		setApproving(true);
		setError(null);
		try {
			await window.tasks.approve(task.id);
			setTasks(await window.tasks.status());
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
		} finally {
			setApproving(false);
		}
	};
	const openSessionFolder = async (sessionId: string): Promise<void> => {
		setOpeningSessionId(sessionId);
		setError(null);
		try {
			await window.agent.openSessionFolder(sessionId);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
		} finally {
			setOpeningSessionId(null);
		}
	};
	const { harness, model } = task;
	const rows = [
		{ title: t('bots.starts', 'Starts'), value: describeTrigger(taskStart(task), bots, t, tasks.map((item) => ({ id: item.id, text: item.prompt }))) },
		{ title: t('settings.cron.form.folder'), value: task.folder ?? t('settings.cron.form.folderWorkspace') },
		harness
			? {
					title: t('bots.typeHarness', 'Harness'),
					value: [
						harness.id,
						harness.modelId,
						harness.toolMode && (harness.toolMode === 'auto' ? t('bots.harnessAllow', 'Allow edits and commands') : t('bots.harnessAsk', 'Ask first')),
					]
						.filter(Boolean)
						.join(' · '),
				}
			: {
					title: t('settings.cron.form.model'),
					value: model ? `${model.providerId} · ${model.modelId}` : t('settings.cron.form.modelDefault'),
				},
		{ title: t('settings.cron.proposal.label'), value: t(task.propose ? 'settings.cron.enabled' : 'settings.cron.disabled') },
		...(task.cronExpression ? [{ title: t('settings.cron.form.catchUp'), value: t(task.catchUp ? 'settings.cron.enabled' : 'settings.cron.disabled') }] : []),
	];
	const lists = [
		{ title: t('settings.cron.form.skills'), names: taskSettings(task).skills, every: t('settings.cron.detail.allSkills') },
		{
			title: t('settings.cron.form.mcp'),
			names: (task.mcp ?? (task.toolsAllow && []))?.map((id) => id.replace(/^mcp__(.+?)__(.+)$/, '$2 ($1)')),
			every: t('settings.cron.detail.allMcp'),
		},
	];
	const runs = new Map((task.runs ?? []).flatMap((run) => (run.sessionId ? [[run.sessionId, run] as const] : [])));
	const openChat = (sessionId: string): void => {
		chat.setSessionId(sessionId);
		navigate('/home');
		window.dispatchEvent(new Event(APP_EVENTS.showChat));
	};
	const deleteHistory = async (sessionId: string): Promise<void> => {
		if (!(await confirm({ title: t('settings.cron.history.delete'), description: t('settings.cron.history.confirmDelete') }))) return;
		setDeletingHistoryId(sessionId);
		setError(null);
		try {
			await window.agent.deleteSession(sessionId);
			forgetDraft(sessionId);
			setHistory((current) => current.filter((session) => session.id !== sessionId));
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : String(caught));
		} finally {
			setDeletingHistoryId(null);
		}
	};
	return (
		<SettingsPageShell>
			{dialog}
			<SettingsPageHeader
				title={task.name}
				description={task.description || t('settings.cron.detail.noDescription')}
				action={
					<div className="flex items-center gap-3">
						{running && (
							<Badge variant="secondary">
								<LoaderCircle className="animate-spin" />
								{t('settings.cron.actions.running')}
							</Badge>
						)}
						{task.pending && (
							<Button type="button" size="sm" disabled={approving} onClick={() => void approve()}>
								{t('settings.cron.actions.approve')}
							</Button>
						)}
					</div>
				}
			/>

			{error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{error}
				</SettingsNotice>
			)}

			{task.pending && (
				<SettingsNotice icon={AlertTriangle}>{t('settings.cron.detail.pendingDescription')}</SettingsNotice>
			)}

			{task.held && (
				<SettingsNotice icon={AlertTriangle}>
					{t(
						task.held === 'month'
							? 'settings.cron.ceilings.heldMonth'
							: 'settings.cron.ceilings.heldUnknown'
					)}
				</SettingsNotice>
			)}

			{task.lastRun?.error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{t('settings.cron.detail.lastRunFailed', {
						time: new Date(task.lastRun.at).toLocaleString(),
						error: task.lastRun.error,
					})}
				</SettingsNotice>
			)}

			<SettingsSection title={t('settings.cron.detailsTitle')}>
				<Card size="sm" className="gap-0! p-0!">
					<Item variant="outline" size="md" className="border-b border-border/60 px-5 py-4">
						<ItemContent>
							<ItemTitle>{t('settings.cron.detail.id')}</ItemTitle>
						</ItemContent>
						<ItemActions className="ml-auto justify-end">
							<code className="max-w-[55vw] truncate text-xs">{task.id}</code>
						</ItemActions>
					</Item>
					{rows.map(({ title, value }) => (
						<Item key={title} variant="outline" size="md" className="border-b border-border/60 px-5 py-4">
							<ItemContent>
								<ItemTitle>{title}</ItemTitle>
							</ItemContent>
							<ItemActions className="ml-auto justify-end">
								<span className="max-w-[55vw] text-right text-xs break-words" title={value}>
									{value}
								</span>
							</ItemActions>
						</Item>
					))}
					<Item variant="outline" size="md" className="border-b border-border/60 px-5 py-4">
						<ItemContent>
							<ItemTitle>{t('settings.cron.detail.createdAt')}</ItemTitle>
						</ItemContent>
						<ItemActions className="ml-auto justify-end">
							<time className="text-xs" dateTime={task.createdAt}>
								{new Date(task.createdAt).toLocaleString()}
							</time>
						</ItemActions>
					</Item>
					<Item variant="outline" size="md" className="px-5 py-4">
						<ItemContent>
							<ItemTitle>{t('settings.cron.detail.updatedAt')}</ItemTitle>
						</ItemContent>
						<ItemActions className="ml-auto justify-end">
							<time className="text-xs" dateTime={task.updatedAt}>
								{new Date(task.updatedAt).toLocaleString()}
							</time>
						</ItemActions>
					</Item>
				</Card>
			</SettingsSection>

			<SettingsSection title={t('settings.cron.detail.promptInput')}>
				<Card size="sm" className="p-4!">
					<pre className="whitespace-pre-wrap break-words font-sans text-xs leading-5 text-foreground">
						{task.prompt}
					</pre>
				</Card>
			</SettingsSection>

			<SettingsSection title={t('settings.cron.form.tools')}>
				<Card size="sm" className="p-4!">
					<p className="text-xs leading-5 text-foreground">
						{task.toolsAllow === undefined
							? t('settings.cron.detail.allTools')
							: task.toolsAllow.length === 0
								? t('settings.cron.detail.noTools')
								: task.toolsAllow
										.map((id) => {
											const name = TOOL_NAMES.get(id);
											return name ? t(`agentTools.names.${name}`, { defaultValue: name }) : id;
										})
										.join(', ')}
					</p>
				</Card>
			</SettingsSection>

			{lists.map(({ title, names, every }) => (
				<SettingsSection key={title} title={title}>
					<Card size="sm" className="p-4!">
						<p className="text-xs leading-5 break-words text-foreground">
							{names === undefined ? every : names.length === 0 ? t('bots.none', 'None') : names.join(', ')}
						</p>
					</Card>
				</SettingsSection>
			))}

			{task.queue && (
				<SettingsSection title={t('settings.cron.queue.title')}>
					<Card size="sm" className="gap-2 p-4!">
						<p className="text-xs leading-5 text-foreground">
							{task.queue.items.length === 0
								? t('settings.cron.queue.empty')
								: t('settings.cron.queue.pending', { count: task.queue.items.length })}
						</p>
						{task.queue.items.map((item) => (
							<p key={item.id} className="text-xs break-words text-muted-foreground">
								{item.text}
								{item.attempts > 0 && ` (${t('settings.cron.queue.attempts', { count: item.attempts })})`}
							</p>
						))}
						{task.queue.dead.length > 0 && (
							<>
								<p className="mt-2 text-xs font-medium">{t('settings.cron.queue.deadTitle')}</p>
								<p className="text-xs text-muted-foreground">{t('settings.cron.queue.deadHint')}</p>
								{task.queue.dead.map((item) => (
									<p key={item.id} className="text-xs break-words text-destructive">
										{item.text}
										{item.error && `: ${item.error}`}
									</p>
								))}
							</>
						)}
					</Card>
				</SettingsSection>
			)}

			<SettingsSection title={t('settings.cron.ceilings.title')}>
				<Card size="sm" className="gap-0! p-0!">
					<Item variant="outline" size="md" className="border-b border-border/60 px-5 py-4">
						<ItemContent>
							<ItemTitle>{t('settings.cron.ceilings.runTokens')}</ItemTitle>
						</ItemContent>
						<ItemActions className="ml-auto justify-end">
							<span className="text-xs">
								{task.ceilings?.runTokens === undefined
									? t('settings.cron.ceilings.none')
									: t('settings.cron.spend.tokens', {
											tokens: task.ceilings.runTokens.toLocaleString(i18n.language),
										})}
							</span>
						</ItemActions>
					</Item>
					<Item variant="outline" size="md" className="border-b border-border/60 px-5 py-4">
						<ItemContent>
							<ItemTitle>{t('settings.cron.ceilings.monthCost')}</ItemTitle>
						</ItemContent>
						<ItemActions className="ml-auto justify-end">
							<span className="text-xs">
								{task.ceilings?.monthMicros === undefined
									? t('settings.cron.ceilings.none')
									: describeCost(task.ceilings.monthMicros, i18n.language)}
							</span>
						</ItemActions>
					</Item>
					<Item variant="outline" size="md" className="px-5 py-4">
						<ItemContent>
							<ItemTitle>{t('settings.cron.ceilings.spent')}</ItemTitle>
						</ItemContent>
						<ItemActions className="ml-auto justify-end">
							<span className="text-xs">{describeSpend(task.spend, t, i18n.language)}</span>
						</ItemActions>
					</Item>
				</Card>
			</SettingsSection>

			<SettingsSection title={t('settings.cron.history.title')}>
				<Card size="sm" className="gap-0! p-0!">
					{history.length === 0 ? (
						<SettingsEmptyState
							icon={History}
							title={t('settings.cron.history.emptyTitle')}
							description={t('settings.cron.history.emptyDescription')}
							className="min-h-28"
						/>
					) : (
						history.map((session, index) => (
							<Item
								key={session.id}
								variant="outline"
								size="md"
								className={`px-5 py-4 ${index < history.length - 1 ? 'border-b border-border/60' : ''}`}
							>
								<ItemContent className="min-w-0">
									<ItemTitle className="text-sm">{session.title.trim() || session.id}</ItemTitle>
								</ItemContent>
								<ItemActions className="ml-auto flex-none justify-end">
									{runs.get(session.id) &&
										(runs.get(session.id)?.error ? (
											<Badge
												variant="destructive"
												title={t('settings.cron.history.failedTitle', { error: runs.get(session.id)?.error })}
											>
												{t('settings.cron.history.failed')}
											</Badge>
										) : runs.get(session.id)?.cancelled ? (
											<Badge variant="outline">{t('settings.cron.history.stopped')}</Badge>
										) : (
											<Badge variant="secondary">{t('settings.cron.history.succeeded')}</Badge>
										))}
									<time
										className="text-xs text-muted-foreground"
										dateTime={new Date(session.createdAtMs).toISOString()}
									>
										{new Date(session.createdAtMs).toLocaleString()}
									</time>
									<Button
										type="button"
										variant="ghost"
										size="icon-sm"
										disabled={deletingHistoryId !== null}
										aria-label={t('settings.cron.history.openChat')}
										title={t('settings.cron.history.openChat')}
										onClick={() => openChat(session.id)}
									>
										<MessageSquare className="size-3.5" />
									</Button>
									<Button
										type="button"
										variant="ghost"
										size="icon-sm"
										disabled={deletingHistoryId !== null || openingSessionId === session.id}
										aria-label={t('settings.cron.history.openFolder')}
										title={t('settings.cron.history.openFolder')}
										onClick={() => void openSessionFolder(session.id)}
									>
										<FolderOpen className="size-3.5" />
									</Button>
									<Button
										type="button"
										variant="destructive"
										size="icon-sm"
										disabled={deletingHistoryId !== null || openingSessionId !== null}
										aria-label={t('settings.cron.history.delete')}
										title={t('settings.cron.history.delete')}
										onClick={() => void deleteHistory(session.id)}
									>
										{deletingHistoryId === session.id ? (
											<LoaderCircle className="size-3.5 animate-spin" />
										) : (
											<Trash2 className="size-3.5" />
										)}
									</Button>
								</ItemActions>
							</Item>
						))
					)}
				</Card>
			</SettingsSection>

			<div className="flex justify-end gap-2">
				<Button
					variant="outline"
					size="sm"
					disabled={deleting}
					onClick={() => navigate(`/settings/tasks/${encodeURIComponent(task.id)}/edit`)}
				>
					{t('common.edit')}
				</Button>
				{running ? (
					<Button variant="outline" size="sm" onClick={() => void stop()}>
						{t('settings.cron.actions.stop')}
					</Button>
				) : (
					<Button size="sm" disabled={deleting || approving} onClick={() => void runNow()}>
						{t('settings.cron.actions.run')}
					</Button>
				)}
				<Button
					variant="destructive"
					size="sm"
					disabled={running || deleting || approving}
					onClick={() => void deleteTask()}
				>
					{deleting ? t('settings.cron.actions.removing') : t('settings.cron.actions.remove')}
				</Button>
			</div>
		</SettingsPageShell>
	);
};

export default TaskDetailsPage;
