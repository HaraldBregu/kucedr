import { useCallback, useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { ChevronLeft } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import { useNavigate } from 'react-router-dom';
import { Collapse } from '@/components/app/Collapse';
import { Resize } from '@/components/app/Resize';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import type { Task } from '@/hooks/tasks';
import { useWidth } from '@/hooks/width';
import { describeTrigger } from '@/pages/home/bots/triggers/describe';
import { SettingsPageShell } from '@/pages/settings/components';
import { TaskCrumbs } from './Crumbs';
import { TaskDetails } from './Details';
import { TaskSession } from './Session';
import { TaskSessions } from './Sessions';
import { taskStart } from './start';

export function TasksPanel({
	list,
	title,
	actions,
	editing,
	picked,
}: {
	readonly list: HTMLDivElement | null;
	// Navigation bar slots: the title on the left, the buttons on the right.
	readonly title: HTMLDivElement | null;
	readonly actions: HTMLDivElement | null;
	readonly editing: boolean;
	readonly picked: string | undefined;
}): ReactElement | null {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { confirm, dialog } = useConfirmation();
	const size = useWidth('tasks-panel-width');
	const [hidden, setHidden] = useState(() => localStorage.getItem('tasks-panel-hidden') === '1');
	const [tasks, setTasks] = useState<Task[]>();
	const [bots, setBots] = useState<Bot[]>([]);
	const [error, setError] = useState('');
	const [session, setSession] = useState<{ task: string; id: string }>();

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
	// The page shows one task only: without one, as after its delete, it goes home.
	useEffect(() => {
		if (tasks && !selected) navigate('/home', { replace: true });
	}, [tasks, selected, navigate]);
	// The session open on the right side, else its list.
	const opened = selected && session?.task === selected.id ? session.id : undefined;
	const show = (next: boolean): void => {
		setHidden(!next);
		localStorage.setItem('tasks-panel-hidden', next ? '0' : '1');
	};

	const act = (action: () => Promise<unknown>): void => {
		setError('');
		void action()
			.then(load)
			.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
	};
	const toggle = (task: Task): void => act(() => (task.running ? window.tasks.stop(task.id) : window.tasks.runNow(task.id)));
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
	const remove = (task: Task): void =>
		void confirm({ title: task.name, description: t('settings.cron.actions.confirmRemove', { id: task.id }) }).then((confirmed) => {
			if (confirmed) act(() => window.tasks.delete(task.id));
		});
	const collapse = selected && (
		<Collapse label={t('navigationBar.backgroundTasksToggle', 'Toggle tasks sidebar')} controls="tasks-panel" hidden={hidden} onToggle={() => show(hidden)} />
	);

	return (
		<>
			{dialog}
			{title &&
				createPortal(
					<TaskCrumbs name={selected?.name ?? (editing ? t('settings.cron.form.editTitle') : undefined)} />,
					title
				)}
			{actions && hidden && collapse && createPortal(collapse, actions)}
			{list &&
				selected &&
				createPortal(
						<SettingsPageShell className="max-w-3xl p-4 sm:p-4">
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
								onRemove={() => remove(selected)}
							/>
						</SettingsPageShell>,
					list
				)}
			{selected && !hidden && (
				<aside
					id="tasks-panel"
					aria-label={t('settings.cron.history.title')}
					className="relative flex shrink-0 flex-col border-l border-sidebar-border/60 bg-sidebar text-sidebar-foreground"
					style={{ width: size.width, maxWidth: '42%' }}
				>
					<Resize label={t('navigationBar.backgroundTasksResize', 'Resize tasks sidebar')} {...size} />
					<div className="flex h-12 shrink-0 items-center gap-1 px-2.5" style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
						{opened && (
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								aria-label={t('start.back')}
								style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
								onClick={() => setSession(undefined)}
							>
								<ChevronLeft />
							</Button>
						)}
						<span className="min-w-0 flex-1 truncate px-1.5 text-xs font-medium text-foreground">
							{t('settings.cron.history.title')}
						</span>
						{collapse}
					</div>
					<div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2.5 pb-4">
						{opened ? (
							<TaskSession key={`${opened}:${selected.running}`} sessionId={opened} />
						) : (
							<TaskSessions task={selected} onOpen={(id) => setSession({ task: selected.id, id })} />
						)}
					</div>
				</aside>
			)}
		</>
	);
}
