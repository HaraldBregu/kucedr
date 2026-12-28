import { useCallback, useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, History, Inbox, Play, Settings2, Square, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import { useNavigate } from 'react-router-dom';
import { Collapse } from '@/components/app/Collapse';
import { Resize } from '@/components/app/Resize';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { Switch } from '@/components/ui/switch';
import { useChatSession } from '@/contexts/chat-session';
import type { Task } from '@/hooks/tasks';
import { useWidth } from '@/hooks/width';
import { cn } from '@/lib/utils';
import { ago } from '@/pages/home/bots/ago';
import { BotRow } from '@/pages/home/bots/Row';
import { BotSection } from '@/pages/home/bots/Section';
import { describeTrigger } from '@/pages/home/bots/triggers/describe';
import { TaskList } from './List';
import { taskStart } from './start';

export function TasksPanel({
	list,
	picked,
	onPick,
	onThread,
}: {
	readonly list: HTMLDivElement | null;
	readonly picked: string | undefined;
	readonly onPick: (id: string) => void;
	readonly onThread: (sessionId: string | undefined) => void;
}): ReactElement | null {
	const { t, i18n } = useTranslation();
	const navigate = useNavigate();
	const { confirm, dialog } = useConfirmation();
	const { sessionId, setSessionId } = useChatSession();
	const size = useWidth('tasks-panel-width');
	const [hidden, setHidden] = useState(() => localStorage.getItem('tasks-panel-hidden') === '1');
	const [tasks, setTasks] = useState<Task[]>();
	const [bots, setBots] = useState<Bot[]>([]);
	const [error, setError] = useState('');
	const title = t('navigationBar.taskSettings');
	const shimmer = { '--foreground': 'var(--sidebar-foreground)' } as CSSProperties;

	const load = useCallback((): Promise<void> => window.tasks.status().then(setTasks), []);
	useEffect(() => {
		void window.bots
			.list()
			.then(setBots)
			.catch(() => undefined);
	}, []);
	useEffect(() => {
		const poll = (): void =>
			void load().catch((caught: unknown) => {
				setTasks((current) => current ?? []);
				setError(caught instanceof Error ? caught.message : String(caught));
			});
		poll();
		const timer = window.setInterval(poll, 2000);
		return () => window.clearInterval(timer);
	}, [load, picked]);

	const selected = tasks?.find((task) => (picked ? task.id === picked : task.sessionIds.includes(sessionId))) ?? tasks?.[0];
	const thread = selected?.sessionIds.at(-1);

	const act = (action: () => Promise<unknown>): void => {
		setError('');
		void action()
			.then(load)
			.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
	};
	const toggle = (task: Task): void => {
		if (!task.running) onPick(task.id);
		act(() => (task.running ? window.tasks.stop(task.id) : window.tasks.runNow(task.id)));
	};
	const state = (task: Task): string =>
		task.running
			? t('settings.cron.actions.running')
			: task.disarmed
				? t('settings.cron.ceilings.disarmedBadge')
				: task.lastRun?.error
					? t('settings.cron.status.failed')
					: task.enabled
						? ''
						: t('settings.cron.status.disabled');
	const own = (tasks ?? []).map((task) => ({ id: task.id, text: task.prompt }));
	const starts = (task: Task): string => describeTrigger(taskStart(task), bots, t, own);
	const runLabel = (task: Task): string => (task.running ? t('settings.cron.actions.stop') : t('settings.cron.actions.run'));
	const chevron = <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />;
	const note = (task: Task): string =>
		state(task) ||
		(task.lastRun ? t('activity.tasks.lastRun', { time: ago(Date.parse(task.lastRun.at), i18n.language) }) : t('activity.tasks.neverRun'));
	const remove = (task: Task): void =>
		void confirm({ title: task.name, description: t('settings.cron.actions.confirmRemove', { id: task.id }) }).then((confirmed) => {
			if (confirmed) act(() => window.tasks.delete(task.id));
		});
	const menu = (task: Task): void =>
		void window.win
			.showContextMenu([
				{ id: 'run', label: runLabel(task) },
				{ id: 'enable', label: task.enabled ? t('settings.cron.actions.disable') : t('settings.cron.actions.enable') },
				{ type: 'separator' },
				{ id: 'edit', label: t('settings.cron.form.editTitle') },
				{ id: 'details', label: t('settings.cron.detailsTitle') },
				{ type: 'separator' },
				{ id: 'delete', label: t('settings.cron.actions.remove') },
			])
			.then((action) => {
				if (action === 'run') toggle(task);
				if (action === 'enable') act(() => window.tasks.setEnabled(task.id, !task.enabled));
				if (action === 'edit') navigate(`/tasks/${encodeURIComponent(task.id)}/edit`);
				if (action === 'details') navigate(`/settings/tasks/${encodeURIComponent(task.id)}/detail`);
				if (action === 'delete') remove(task);
			});
	const collapse = (
		<Collapse
			label={t('navigationBar.backgroundTasksToggle', 'Toggle tasks sidebar')}
			controls="tasks-panel"
			hidden={hidden}
			onToggle={() => {
				setHidden(!hidden);
				localStorage.setItem('tasks-panel-hidden', hidden ? '0' : '1');
			}}
		/>
	);

	const slot = hidden && document.getElementById('tasks-panel-slot');
	return (
		<>
			{dialog}
			{list &&
				createPortal(
					<TaskList
						tasks={tasks}
						bots={bots}
						selected={selected}
						error={error}
						summary={(task) => [starts(task), note(task)].filter(Boolean).join(' · ')}
						onPick={onPick}
						onMenu={menu}
					/>,
					list
				)}
			{hidden ? (
				slot && createPortal(collapse, slot)
			) : (
				<aside
					id="tasks-panel"
					aria-label={title}
					className="relative flex shrink-0 flex-col border-l border-sidebar-border/60 bg-sidebar text-sidebar-foreground"
					style={{ width: size.width, maxWidth: '42%' }}
				>
					<Resize label={t('navigationBar.backgroundTasksResize', 'Resize tasks sidebar')} {...size} />
					<div className="flex h-12 shrink-0 items-center justify-between gap-2 px-2.5" style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
						<span className="min-w-0 truncate px-1.5 text-xs font-medium text-foreground">{title}</span>
						{collapse}
					</div>
					<div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2.5 pb-4 [&>*]:shrink-0">
						{error && !list && (
							<p role="alert" className="px-3 text-xs text-destructive">
								{error}
							</p>
						)}
						{selected && (
							<>
								<BotSection id="task-setup" bare title={<span className="truncate">{selected.name}</span>}>
									<BotRow
										title={
											selected.running ? (
												<TextShimmer duration={2} style={shimmer}>
													{state(selected)}
												</TextShimmer>
											) : (
												<span className={cn(selected.lastRun?.error && 'text-destructive')}>
													{state(selected) || t('settings.cron.status.active')}
												</span>
											)
										}
										hint={
											<span className="line-clamp-3">
												{[
													starts(selected),
													selected.nextRun ? t('activity.tasks.nextRun', { time: new Date(selected.nextRun).toLocaleString() }) : '',
													selected.lastRun
														? t('activity.tasks.lastRun', { time: new Date(selected.lastRun.at).toLocaleString() })
														: t('activity.tasks.neverRun'),
													selected.lastRun?.error ?? '',
												]
													.filter(Boolean)
													.join(' · ')}
											</span>
										}
									>
										<Button
											type="button"
											variant="outline"
											size="icon"
											className="rounded-full"
											aria-label={runLabel(selected)}
											title={runLabel(selected)}
											onClick={() => toggle(selected)}
										>
											{selected.running ? <Square className="fill-current" /> : <Play className="fill-current" />}
										</Button>
									</BotRow>
									<BotRow title={t('settings.cron.detail.enabled')} hint={t('settings.cron.detail.enabledDescription')}>
										<Switch
											checked={selected.enabled}
											aria-label={t('settings.cron.detail.enabled')}
											onCheckedChange={(enabled) => act(() => window.tasks.setEnabled(selected.id, enabled))}
										/>
									</BotRow>
									{thread && list && (
										<BotRow
											title={t('navigationBar.taskThread')}
											onClick={() => {
												setSessionId(thread);
												onThread(thread);
											}}
										>
											{chevron}
										</BotRow>
									)}
									<BotRow
										title={t('settings.cron.detailsTitle')}
										onClick={() => navigate(`/settings/tasks/${encodeURIComponent(selected.id)}/detail`)}
									>
										{chevron}
									</BotRow>
									<BotRow title={t('settings.cron.form.editTitle')} onClick={() => navigate(`/tasks/${encodeURIComponent(selected.id)}/edit`)}>
										{chevron}
									</BotRow>
								</BotSection>
								<div className="border-t">
									<BotRow title={<span className="text-destructive">{t('settings.cron.actions.remove')}</span>} onClick={() => remove(selected)}>
										<Trash2 className="size-4 shrink-0 text-destructive" aria-hidden="true" />
									</BotRow>
								</div>
							</>
						)}
						<div className="border-t pt-2">
							<BotRow icon={Settings2} title={t('navigationBar.taskDefaults')} onClick={() => navigate('/settings/tasks')}>
								{chevron}
							</BotRow>
							<BotRow icon={History} title={t('settings.cron.history.pageTitle')} onClick={() => navigate('/settings/tasks/history')}>
								{chevron}
							</BotRow>
							<BotRow icon={Inbox} title={t('settings.cron.inbox.pageTitle')} onClick={() => navigate('/settings/tasks/inbox')}>
								{chevron}
							</BotRow>
						</div>
					</div>
				</aside>
			)}
		</>
	);
}
