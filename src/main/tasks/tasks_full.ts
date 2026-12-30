import { MAX_RUNNING_TASKS } from './tasks_limits';
import { coded, running } from './tasks_module_state';
import type { TaskSchedule } from './tasks_types';

// Whether no place is free for the task. A task on a coding agent can wait for the user's answer with no time limit, so those have
// places of their own and hold up no task on a model.
export function full(schedule: TaskSchedule): boolean {
	const own = Boolean(schedule.harness);
	return [...running.keys()].filter((id) => coded.has(id) === own).length >= MAX_RUNNING_TASKS;
}
