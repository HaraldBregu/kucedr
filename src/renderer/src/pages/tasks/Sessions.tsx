import { useEffect, useState, type ReactElement } from 'react';
import { ChevronRight } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { AgentSessionSummary } from '@shared/agent_types';
import type { Task } from '@/hooks/tasks';
import { cn } from '@/lib/utils';
import { BotRow } from '@/pages/home/bots/Row';
import { BotSection } from '@/pages/home/bots/Section';

// The sessions a picked task's runs made, newest first, in a section that folds; a click opens one on the right.
export function TaskSessions({
	task,
	open,
	onOpen,
}: {
	readonly task: Task;
	readonly open: string | undefined;
	readonly onOpen: (sessionId: string) => void;
}): ReactElement {
	const { t } = useTranslation();
	const [history, setHistory] = useState<AgentSessionSummary[]>([]);
	const runCount = task.runs?.length ?? 0;
	useEffect(() => {
		void window.tasks
			.history(task.id)
			.then((sessions) => setHistory([...sessions].sort((a, b) => b.createdAtMs - a.createdAtMs)))
			.catch(() => setHistory([]));
	}, [task.id, task.running, runCount]);

	const runs = new Map((task.runs ?? []).flatMap((run) => (run.sessionId ? [[run.sessionId, run] as const] : [])));
	return (
		<BotSection id="task-sessions" bare count={history.length} title={t('settings.cron.history.title')}>
			{/* ponytail: a scrolling box, not paging; page it if tasks keep thousands of sessions */}
			<div className="max-h-80 overflow-y-auto">
				{history.length === 0 ? (
					<BotRow title={t('settings.cron.history.emptyTitle')} hint={t('settings.cron.history.emptyDescription')} />
				) : (
					history.map((session, index) => {
						const run = runs.get(session.id);
						const result = run?.error
							? t('settings.cron.history.failed')
							: run?.cancelled
								? t('settings.cron.history.stopped')
								: run
									? t('settings.cron.history.succeeded')
									: task.running && index === 0
										? t('settings.cron.actions.running')
										: '';
						return (
							<BotRow
								key={session.id}
								title={new Date(session.createdAtMs).toLocaleString()}
								hint={result && <span className={cn(run?.error && 'text-destructive')} title={run?.error}>{result}</span>}
								current={session.id === open}
								onClick={() => onOpen(session.id)}
							>
								<ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
							</BotRow>
						);
					})
				)}
			</div>
		</BotSection>
	);
}
