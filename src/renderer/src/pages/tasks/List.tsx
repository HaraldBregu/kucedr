import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { SPLIT_ITEM_ACTIVE_CLASS, SPLIT_ITEM_CLASS } from '@/components/app/base/page';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import type { Task } from '@/hooks/tasks';
import { cn } from '@/lib/utils';
import { taskIcon } from './icon';
import { taskStart } from './start';

// The left side of the tasks page: every background task of the workspace, with its state or else what starts it.
export function TaskList({
	tasks,
	picked,
	starts,
	state,
	onOpen,
}: {
	readonly tasks: readonly Task[];
	readonly picked: string | undefined;
	readonly starts: (task: Task) => string;
	readonly state: (task: Task) => string;
	readonly onOpen: (id: string) => void;
}): ReactElement {
	const { t } = useTranslation();
	if (tasks.length === 0)
		return (
			<div className="grid gap-1 px-5 py-4 text-sm">
				<p className="font-medium">{t('settings.cron.emptyTitle')}</p>
				<p className="text-muted-foreground">{t('settings.cron.emptyDescription')}</p>
			</div>
		);
	return (
		<nav aria-label={t('navigationBar.backgroundTasks', 'Background tasks')} className="p-2">
			<ul className="grid gap-0.5">
				{tasks.map((task) => {
					const Icon = taskIcon(taskStart(task));
					return (
						<li key={task.id} className="min-w-0">
							<button
								type="button"
								className={cn(SPLIT_ITEM_CLASS, 'min-w-0', task.id === picked && SPLIT_ITEM_ACTIVE_CLASS)}
								aria-current={task.id === picked ? 'page' : undefined}
								onClick={() => onOpen(task.id)}
							>
								<Icon className="text-muted-foreground" aria-hidden="true" />
								<span className="min-w-0 flex-1 truncate text-left">
									{task.running ? (
										<TextShimmer duration={2} className="truncate">
											{task.name}
										</TextShimmer>
									) : (
										<span className={cn('block truncate', task.disabled && 'text-muted-foreground')}>{task.name}</span>
									)}
								</span>
								<span className={cn('max-w-[40%] shrink truncate text-xs font-normal text-muted-foreground', !task.running && !task.disabled && !task.pending && task.lastRun?.error && 'text-destructive')} title={state(task) || starts(task)}>
										{state(task) || starts(task)}
									</span>
								</span>
							</button>
						</li>
					);
				})}
			</ul>
		</nav>
	);
}
