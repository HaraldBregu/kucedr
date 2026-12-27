import { useCallback, useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { MoreVertical, Play, Plus, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { SPLIT_ITEM_ACTIVE_CLASS, SPLIT_ITEM_CLASS } from '@/components/app/base/page';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { useChatSession } from '@/contexts/chat-session';
import type { Task } from '@/hooks/tasks';
import { cn } from '@/lib/utils';
import { describeSchedule } from '@/pages/settings/pages/tasks/schedule';

export function TasksPanel({ onThread }: { readonly onThread: (sessionId: string | undefined) => void }): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { confirm, dialog } = useConfirmation();
	const { sessionId, setSessionId } = useChatSession();
	const [tasks, setTasks] = useState<Task[]>();
	const [picked, setPicked] = useState<string>();
	const [error, setError] = useState('');
	const title = t('navigationBar.backgroundTasks', 'Background tasks');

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

	const selected = tasks?.find((task) => (picked ? task.id === picked : task.sessionIds.includes(sessionId)));
	const thread = selected?.sessionIds.at(-1);
	useEffect(() => {
		onThread(thread);
		if (thread) setSessionId(thread);
	}, [thread, onThread, setSessionId]);

	const act = (action: () => Promise<unknown>): void => {
		setError('');
		void action()
			.then(load)
			.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
	};
	const run = (task: Task): void => {
		setPicked(task.id);
		act(() => window.tasks.runNow(task.id));
	};
	const stop = (task: Task): void => act(() => window.tasks.stop(task.id));
	const remove = (task: Task): void =>
		void confirm({ title: task.name, description: t('settings.cron.actions.confirmRemove', { id: task.id }) }).then((confirmed) => {
			if (confirmed) act(() => window.tasks.delete(task.id));
		});
	const menu = (task: Task): void =>
		void window.win
			.showContextMenu([
				task.running
					? { id: 'stop', label: t('settings.cron.actions.stop') }
					: { id: 'run', label: t('settings.cron.actions.run') },
				{ id: 'toggle', label: task.enabled ? t('settings.cron.actions.disable') : t('settings.cron.actions.enable') },
				{ type: 'separator' },
				{ id: 'details', label: t('settings.cron.detailsTitle') },
				{ id: 'edit', label: t('common.edit') },
				{ type: 'separator' },
				{ id: 'delete', label: t('settings.cron.actions.remove'), enabled: !task.running },
			])
			.then((action) => {
				if (action === 'run') run(task);
				if (action === 'stop') stop(task);
				if (action === 'toggle') act(() => window.tasks.setEnabled(task.id, !task.enabled));
				if (action === 'details' || action === 'edit') navigate(`/settings/tasks/${encodeURIComponent(task.id)}/${action === 'edit' ? 'edit' : 'detail'}`);
				if (action === 'delete') remove(task);
			});

	return (
		<aside
			id="tasks-panel"
			aria-label={title}
			className="flex w-80 shrink-0 flex-col border-l border-sidebar-border/60 bg-sidebar text-sidebar-foreground"
		>
			{dialog}
			<div className="flex h-12 shrink-0 items-center justify-between gap-2 px-2.5" style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
				<h2 className="truncate px-2.5 text-sm font-medium">{title}</h2>
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					aria-label={t('settings.cron.form.newTitle')}
					title={t('settings.cron.form.newTitle')}
					style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
					onClick={() => navigate('/settings/tasks/new')}
				>
					<Plus />
				</Button>
			</div>
			{error && (
				<p role="alert" className="px-5 pb-2 text-xs text-destructive">
					{error}
				</p>
			)}
			{tasks?.length === 0 && (
				<div className="px-5 py-1 text-xs text-muted-foreground">
					<p className="text-sidebar-foreground">{t('settings.cron.emptyTitle')}</p>
					<p>{t('settings.cron.emptyDescription')}</p>
				</div>
			)}
			<nav aria-label={title} className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-2">
				<ul className="flex min-w-0 flex-col gap-1">
					{tasks?.map((task) => {
						const current = task.id === selected?.id;
						const state = task.running
							? t('settings.cron.actions.running')
							: task.disarmed
								? t('settings.cron.ceilings.disarmedBadge')
								: task.lastRun?.error
									? t('settings.cron.status.failed')
									: task.enabled
										? ''
										: t('settings.cron.status.disabled');
						return (
							<li key={task.id} className="group/item relative flex min-w-0 items-center">
								<button
									type="button"
									aria-current={current ? 'true' : undefined}
									className={cn(
										SPLIT_ITEM_CLASS,
										'h-auto min-w-0 flex-1 flex-col items-start gap-0.5 px-3 py-1.5 text-sidebar-foreground/70 group-hover/item:bg-sidebar-accent',
										current && SPLIT_ITEM_ACTIVE_CLASS
									)}
									onClick={() => setPicked(task.id)}
									onKeyDown={(event) => {
										if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
										event.preventDefault();
										menu(task);
									}}
									onContextMenu={(event) => {
										event.preventDefault();
										menu(task);
									}}
								>
									{task.running ? (
										<TextShimmer duration={2} className="max-w-full" style={{ '--foreground': 'var(--sidebar-foreground)' } as CSSProperties}>
											{task.name}
										</TextShimmer>
									) : (
										<span className="max-w-full">{task.name}</span>
									)}
									<span className="max-w-full text-xs font-normal text-muted-foreground">
										{[describeSchedule(task.cronExpression, t), state].filter(Boolean).join(' · ')}
									</span>
								</button>
								<div className="absolute right-1 flex bg-sidebar-accent opacity-0 group-hover/item:opacity-100 focus-within:opacity-100 before:pointer-events-none before:absolute before:inset-y-0 before:right-full before:w-6 before:bg-linear-to-l before:from-sidebar-accent before:to-transparent">
									<Button
										type="button"
										variant="ghost"
										size="icon-xs"
										aria-label={`${task.running ? t('settings.cron.actions.stop') : t('settings.cron.actions.run')} ${task.name}`}
										title={task.running ? t('settings.cron.actions.stop') : t('settings.cron.actions.run')}
										onClick={() => (task.running ? stop(task) : run(task))}
									>
										{task.running ? <Square /> : <Play />}
									</Button>
									<Button
										type="button"
										variant="ghost"
										size="icon-xs"
										aria-label={`${t('common.more', 'More')} ${task.name}`}
										title={t('common.more', 'More')}
										onClick={() => menu(task)}
									>
										<MoreVertical />
									</Button>
								</div>
							</li>
						);
					})}
				</ul>
			</nav>
		</aside>
	);
}
