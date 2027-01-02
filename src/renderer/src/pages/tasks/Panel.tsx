import { useCallback, useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { Plus } from '@kucedr/icons';
import type { Bot } from '@shared/bot';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable';
import type { Task } from '@/hooks/tasks';
import { describeTriggers } from '@/pages/home/bots/triggers/summary';
import type { ChatLink } from '@/pages/home/components/links';
import { SidePanel } from '@/pages/home/Side';
import { SettingsPageShell } from '@/pages/settings/components';
import { TaskDetails } from './Details';
import TaskForm from './Form';
import { TaskList } from './List';
import { taskPath } from './path';
import { TaskSession } from './Session';
import { TaskSessions } from './Sessions';
import { taskStarts } from './starts';

// The tasks page: the list and, beside it under the same navigation bar, the picked task; its open session has a container of its own.
export function TasksPanel({
	list,
	title,
	picked,
	session,
	onLinks,
}: {
	readonly list: HTMLDivElement | null;
	readonly title: HTMLDivElement | null;
	readonly picked: string | undefined;
	readonly session: string | undefined;
	// Told the documents and links of the open session, for its details container.
	readonly onLinks: (sessionId: string, links: readonly ChatLink[]) => void;
}): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const location = useLocation();
	const { confirm, dialog } = useConfirmation();
	const [tasks, setTasks] = useState<Task[]>();
	// The task picked when the list was last read: one just made, or of the workspace the window moved to, is in no earlier list.
	const [listed, setListed] = useState<string>();
	const [bots, setBots] = useState<Bot[]>([]);
	const [error, setError] = useState('');
	const [adding, setAdding] = useState(false);

	useEffect(() => {
		void window.bots
			.list()
			.then(setBots)
			.catch(() => undefined);
	}, []);
	const load = useCallback((): Promise<void> => window.tasks.status().then(setTasks), []);
	useEffect(() => {
		const poll = (): void =>
			void load()
				.catch((caught: unknown) => {
					setTasks((current) => current ?? []);
					setError(caught instanceof Error ? caught.message : String(caught));
				})
				.then(() => setListed(picked));
		poll();
		const timer = window.setInterval(poll, 2000);
		return () => window.clearInterval(timer);
	}, [load, picked]);

	const selected = tasks?.find((task) => task.id === picked);
	const first = tasks?.[0]?.id;
	// Without a task picked, as after its delete, the page opens the first one. Under Settings that waits until they close, as it
	// would close them; the location here changes only then.
	useEffect(() => {
		if (selected || window.location.hash.startsWith('#/settings')) return;
		if (picked ? listed === picked : first) navigate(taskPath(picked ? undefined : first), { replace: true });
	}, [listed, picked, first, selected, navigate, location]);

	const opened = selected?.runs?.find((run) => run.sessionId === session);
	const own = (tasks ?? []).map((task) => ({ id: task.id, text: task.prompt }));
	const starts = (task: Task): string => describeTriggers(taskStarts(task), bots, t, own);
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
			: task.disabled
				? t('settings.cron.status.disabled')
				: task.pending
				? t('settings.cron.status.pending')
				: task.lastRun?.error
					? t('settings.cron.status.failed')
					: '';
	const remove = (task: Task): void =>
		void confirm({ title: task.name, description: t('settings.cron.actions.confirmRemove', { id: task.id }), phrase: task.name }).then((confirmed) => {
			if (confirmed) act(() => window.tasks.delete(task.id));
		});
	const alert = error && (
		<p role="alert" className="px-3 text-xs text-destructive">
			{error}
		</p>
	);
	return (
		<>
			{dialog}
			{adding && (
				<TaskForm
					onClose={(id) => {
						setAdding(false);
						if (id) navigate(taskPath(id));
					}}
				/>
			)}
			{title &&
				createPortal(
					<>
						<span className="min-w-0 truncate font-medium">{t('navigationBar.backgroundTasks', 'Background tasks')}</span>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							className="shrink-0 rounded-full text-muted-foreground"
							style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
							aria-label={t('settings.cron.form.newTitle')}
							title={t('settings.cron.form.newTitle')}
							onClick={() => setAdding(true)}
						>
							<Plus className="size-4" />
						</Button>
					</>,
					title
				)}
			{list &&
				createPortal(
					<ResizablePanelGroup orientation="horizontal" className="min-h-0">
						<ResizablePanel id="tasks-list" defaultSize={240} minSize={160} maxSize={480} groupResizeBehavior="preserve-pixel-size" className="min-w-0 overflow-y-auto">
							{!selected && alert}
							{tasks && <TaskList tasks={tasks} picked={picked} starts={starts} state={state} onOpen={(id) => navigate(taskPath(id))} />}
						</ResizablePanel>
						{selected && (
							<>
								<ResizableHandle aria-label={t('settings.cron.detail.resizeList')} className="bg-transparent" />
								<ResizablePanel id="task-details" minSize={240} className="min-w-0">
								<section id="task-panel" aria-label={selected.name} className="h-full min-h-0 min-w-0 overflow-auto">
									<SettingsPageShell className="mx-0 w-[40rem] max-w-none p-4 sm:p-4">
										{alert}
										<TaskDetails
											key={selected.id}
											task={selected}
											starts={starts(selected)}
											state={state(selected)}
											sessions={<TaskSessions task={selected} open={session} onOpen={(id) => navigate(taskPath(selected.id, id))} />}
											onRun={() => toggle(selected)}
											onApprove={(seen) => act(() => window.tasks.approve(selected.id, seen))}
											onDisable={(disabled) => act(() => window.tasks.update(selected.id, { disabled }))}
											onRemove={() => remove(selected)}
										/>
									</SettingsPageShell>
								</section>
								</ResizablePanel>
							</>
						)}
					</ResizablePanelGroup>,
					list
				)}
			{picked && session && (
				<SidePanel
					title={opened ? new Date(opened.at).toLocaleString() : t('settings.cron.history.title')}
					onClose={() => navigate(taskPath(picked))}
				>
					{selected && <TaskSession key={`${session}:${selected.running}`} sessionId={session} folder={selected.folder} onLinks={onLinks} />}
				</SidePanel>
			)}
		</>
	);
}
