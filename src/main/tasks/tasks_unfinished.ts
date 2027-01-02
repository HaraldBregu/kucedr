import { running } from './tasks_module_state';

export function unfinishedTasks(): number {
	return [...running.values()].filter((controller) => !controller.signal.aborted).length;
}
