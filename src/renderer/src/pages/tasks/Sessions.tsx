import { useEffect, useState, type ReactElement } from 'react';
import { ChevronRight, History } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { AgentSessionSummary } from '@shared/agent_types';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import type { Task } from '@/hooks/tasks';
import { cn } from '@/lib/utils';
import { BotRow } from '@/pages/home/bots/Row';

// The right side of the tasks page for a picked task: the sessions its runs made, newest first.
export function TaskSessions({
	task,
	open,
	onOpen,
}: {
	readonly task: Task;
	// The session shown in the centre.
	readonly open?: string;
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

	if (history.length === 0)
		return (
			<Empty className="py-10">
				<EmptyHeader>
					<EmptyMedia variant="icon">
						<History />
					</EmptyMedia>
					<EmptyTitle>{t('settings.cron.history.emptyTitle')}</EmptyTitle>
					<EmptyDescription>{t('settings.cron.history.emptyDescription')}</EmptyDescription>
				</EmptyHeader>
			</Empty>
		);
	const runs = new Map((task.runs ?? []).flatMap((run) => (run.sessionId ? [[run.sessionId, run] as const] : [])));
	return (
		<>
			{history.map((session, index) => {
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
			})}
		</>
	);
}
