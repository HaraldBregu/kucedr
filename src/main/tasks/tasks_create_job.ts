import { createTaskJob } from './tasks_create_task_job';
import { crons } from './tasks_crons';
import type { TaskJobHandle } from './tasks_internal_types';
import type { TaskSchedule } from './tasks_types';

// One job for all the times a task starts at.
export function createJob(schedule: TaskSchedule): TaskJobHandle | undefined {
	const jobs = crons(schedule).flatMap((expression) => createTaskJob(schedule, expression) ?? []);
	if (!jobs.length) return undefined;
	return {
		stop: () => {
			for (const job of jobs) job.stop();
		},
		getNextRun: () =>
			jobs
				.flatMap((job) => job.getNextRun() ?? [])
				.sort((left, right) => left.getTime() - right.getTime())
				.at(0) ?? null,
	};
}
