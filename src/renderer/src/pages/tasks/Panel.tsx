import { useCallback, useEffect, useState, type ReactElement } from 'react';
import type { Bot } from '@shared/bot';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { useConfirmation } from '@/components/ui/confirmation';
import type { Task } from '@/hooks/tasks';
import { describeTriggers } from '@/pages/home/bots/triggers/summary';
import type { ChatLink } from '@/pages/home/components/links';
import { HistoryPage } from '@/pages/home/History';
import { TaskDetails } from './Details';
import { TaskSession } from './Session';
import { TaskSessions } from './Sessions';
import { taskStarts } from './starts';

export function TasksPanel({
	list,
	title,
	picked,
	session,
	onLinks,
}: {
	readonly list: HTMLDivElement | null;
	readonly title: HTMLDivElement | null;
	readonly picked: string;
	readonly session: string | undefined;
	// Told the documents and links of the open session, for its details container.
	readonly onLinks: (sessionId: string, links: readonly ChatLink[]) => void;
}): ReactElement | null {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const location = useLocation();
	const { confirm, dialog } = useConfirmation();
	const [tasks, setTasks] = useState<Task[]>();
	// The task picked when the list was last read: one just made, or of the workspace the window moved to, is in no earlier list.
	const [listed, setListed] = useState<string>();
	const [bots, setBots] = useState<Bot[]>([]);
	const [error, setError] = useState('');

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
	// The page shows one task only: without one, as after its delete, it goes home. Under Settings that waits until they close, as it
	// would close them; the location here changes only then.
	useEffect(() => {
		if (listed === picked && !selected && !window.location.hash.startsWith('#/settings')) navigate('/home', { replace: true });
	}, [listed, picked, selected, navigate, location]);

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
	return (
		<>
			{dialog}
			{selected && (
				<HistoryPage
					list={list}
					title={title}
					name={selected.name}
					error={error}
					detail={
						<TaskDetails
							task={selected}
							starts={starts(selected)}
							state={state(selected)}
							sessions={<TaskSessions task={selected} open={session} onOpen={(id) => navigate(`/tasks/${selected.id}/${id}`)} />}
							onRun={() => toggle(selected)}
							onApprove={(seen) => act(() => window.tasks.approve(selected.id, seen))}
							onDisable={(disabled) => act(() => window.tasks.update(selected.id, { disabled }))}
							onRemove={() => remove(selected)}
						/>
					}
					panel={
						session
							? {
									title: opened ? new Date(opened.at).toLocaleString() : t('settings.cron.history.title'),
									onClose: () => navigate(`/tasks/${selected.id}`),
									children: <TaskSession key={`${session}:${selected.running}`} sessionId={session} folder={selected.folder} onLinks={onLinks} />,
								}
							: undefined
					}
				/>
			)}
		</>
	);
}
