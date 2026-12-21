import type { TaskSchedule } from './tasks_types';

export function withItem(schedule: TaskSchedule, text: string | undefined): TaskSchedule {
	return text === undefined
		? schedule
		: { ...schedule, prompt: `${schedule.prompt}\n\nThe item for this run:\n${text}` };
}
