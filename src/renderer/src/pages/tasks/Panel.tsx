import { useCallback, useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import { useNavigate } from 'react-router-dom';
import { Collapse } from '@/components/app/Collapse';
import { Resize } from '@/components/app/Resize';
import { useConfirmation } from '@/components/ui/confirmation';
import { useChatSession } from '@/contexts/chat-session';
import type { Task } from '@/hooks/tasks';
import { useWidth } from '@/hooks/width';
import { ago } from '@/pages/home/bots/ago';
import { describeTrigger } from '@/pages/home/bots/triggers/describe';
import { TaskActions } from './Actions';
import { TaskCrumbs } from './Crumbs';
import { TaskDetails } from './Details';
import { TaskList } from './List';
import { TaskResult } from './Result';
import { taskStart } from './start';

export function TasksPanel({
	list,
	title,
	actions,
	view,
	picked,
	onPick,
	onThread,
}: {
	readonly list: HTMLDivElement | null;
	// Navigation bar slots: the title on the left, the buttons on the right.
	readonly title: HTMLDivElement | null;
	readonly actions: HTMLDivElement | null;
	readonly view: 'list' | 'thread' | 'new' | 'edit';
	readonly picked: string | undefined;
	readonly onPick: (id?: string) => void;
	readonly onThread: (sessionId: string | undefined) => void;
}): ReactElement | null {
	const { t, i18n } = useTranslation();
	const navigate = useNavigate();
	const { confirm, dialog } = useConfirmation();
	const { setSessionId } = useChatSession();
	const size = useWidth('tasks-panel-width');
	const [hidden, setHidden] = useState(() => localStorage.getItem('tasks-panel-hidden') === '1');
	const [tasks, setTasks] = useState<Task[]>();
	const [bots, setBots] = useState<Bot[]>([]);
	const [error, setError] = useState('');
	const [chosen, setChosen] = useState<string>();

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

	const selected = tasks?.find((task) => task.id === picked);
	// The run whose result the right sidebar shows: the one picked in the details, else the newest finished one.
	const shown = selected && (chosen && selected.sessionIds.includes(chosen) ? chosen : selected.runs?.find((run) => run.sessionId)?.sessionId);
	const result = selected?.runs?.find((run) => run.sessionId === shown);
	const show = (next: boolean): void => {
		setHidden(!next);
		localStorage.setItem('tasks-panel-hidden', next ? '0' : '1');
	};
	const pick = (id: string): void => {
		show(true);
		onPick(id);
	};

	const act = (action: () => Promise<unknown>): void => {
		setError('');
		void action()
			.then(load)
			.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
	};
	const toggle = (task: Task): void => {
		if (!task.running) pick(task.id);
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
				if (action === 'details') pick(task.id);
				if (action === 'delete') remove(task);
			});
	const open = (thread: string): void => {
		setSessionId(thread);
		onThread(thread);
	};
	const form = view === 'new' || view === 'edit';
	const collapse = shown && view !== 'new' && (
		<Collapse label={t('navigationBar.backgroundTasksToggle', 'Toggle tasks sidebar')} controls="tasks-panel" hidden={hidden} onToggle={() => show(hidden)} />
	);

	return (
		<>
			{dialog}
			{title &&
				createPortal(
					<TaskCrumbs
						name={view === 'new' ? t('settings.cron.form.newTitle') : (selected?.name ?? (form ? t('settings.cron.form.editTitle') : undefined))}
						onBack={view === 'list' && !selected ? undefined : () => onPick()}
					/>,
					title
				)}
			{actions && createPortal(<TaskActions create={view !== 'new'}>{hidden && collapse}</TaskActions>, actions)}
			{list &&
				createPortal(
					selected ? (
						<div className="mx-auto flex max-w-3xl flex-col gap-1 p-4">
							{error && (
								<p role="alert" className="px-3 text-xs text-destructive">
									{error}
								</p>
							)}
							<TaskDetails
								task={selected}
								starts={starts(selected)}
								state={state(selected)}
								onRun={() => toggle(selected)}
								onEnable={(enabled) => act(() => window.tasks.setEnabled(selected.id, enabled))}
								onOpen={(run) => {
									setChosen(run);
									show(true);
								}}
								open={shown}
								onRemove={() => remove(selected)}
							/>
						</div>
					) : (
					<TaskList
						tasks={tasks}
						bots={bots}
						selected={selected}
						error={error}
						summary={(task) => [starts(task), note(task)].filter(Boolean).join(' · ')}
						onPick={pick}
						onMenu={menu}
					/>
					),
					list
				)}
			{selected && shown && view !== 'new' && !hidden && (
				<aside
					id="tasks-panel"
					aria-label={t('navigationBar.taskResult')}
					className="relative flex shrink-0 flex-col border-l border-sidebar-border/60 bg-sidebar text-sidebar-foreground"
					style={{ width: size.width, maxWidth: '42%' }}
				>
					<Resize label={t('navigationBar.backgroundTasksResize', 'Resize tasks sidebar')} {...size} />
					<div className="flex h-12 shrink-0 items-center justify-between gap-2 px-2.5" style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
						<span className="min-w-0 truncate px-1.5 text-xs font-medium text-foreground">
							{t('navigationBar.taskResult')}
							{result && ` · ${new Date(result.at).toLocaleString()}`}
						</span>
						{collapse}
					</div>
					<div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-4">
						<TaskResult key={shown} sessionId={shown} error={result?.error} onOpen={form ? undefined : () => open(shown)} />
					</div>
				</aside>
			)}
		</>
	);
}
