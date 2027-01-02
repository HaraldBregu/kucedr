import type { TaskSchedule } from './tasks_types';

// Every time a task starts at, as cron.
export function crons({ cronExpression, also = [] }: Pick<TaskSchedule, 'cronExpression' | 'also'>): string[] {
	return [...(cronExpression ? [cronExpression] : []), ...also.flatMap((trigger) => (trigger.kind === 'schedule' ? [trigger.cron] : []))];
}
