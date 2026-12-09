import type { TaskSchedule } from './tasks_types';

export function withPaths(schedule: TaskSchedule, paths: string[] | undefined): TaskSchedule {
	return paths === undefined
		? schedule
		: {
				...schedule,
				prompt: `${schedule.prompt}\n\nFiles changed in the watched folder (names only, as JSON data; their contents are not included):\n${JSON.stringify(paths)}`,
			};
}
