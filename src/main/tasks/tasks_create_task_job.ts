import cron from 'node-cron';
import { fire } from './tasks_fire';
import { cronInterval } from './tasks_interval';
import { MIN_TASK_INTERVAL_MINUTES, MISSED_DELAY_MS } from './tasks_limits';
import type { TaskJobHandle } from './tasks_internal_types';
import type { TaskSchedule } from './tasks_types';

export function createTaskJob(schedule: TaskSchedule): TaskJobHandle | undefined {
	if (!schedule.cronExpression || !cron.validate(schedule.cronExpression)) {
		console.warn(
			'[Task]',
			`Schedule ${schedule.id} has an invalid cron expression: ${schedule.cronExpression}`
		);
		return undefined;
	}
	if (cronInterval(schedule.cronExpression) < MIN_TASK_INTERVAL_MINUTES) {
		console.warn(
			'[Task]',
			`Schedule ${schedule.id} skipped: it runs more often than every ${MIN_TASK_INTERVAL_MINUTES} minutes.`
		);
		return undefined;
	}
	let missed: NodeJS.Timeout | undefined;
	const run = (): void => {
		clearTimeout(missed);
		fire(schedule.id);
	};
	const task = cron.schedule(schedule.cronExpression, run, {
		name: `tasks:${schedule.id}`,
		missedExecutionTolerance: 60_000,
	});
	if (schedule.catchUp)
		task.on('execution:missed', () => {
			clearTimeout(missed);
			missed = setTimeout(run, MISSED_DELAY_MS);
			missed.unref();
		});
	return {
		stop: () => {
			clearTimeout(missed);
			return task.destroy();
		},
		getNextRun: () => task.getNextRun(),
	};
}
