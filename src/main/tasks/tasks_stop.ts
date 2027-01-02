import { closeHooks } from './tasks_hook_close';
import { tasks, waiting, watchers } from './tasks_module_state';
import { unwatch } from './tasks_unwatch';

export async function stopTask(): Promise<void> {
	for (const task of tasks.values()) task.stop();
	tasks.clear();
	waiting.clear();
	for (const id of [...watchers.keys()]) unwatch(id);
	closeHooks();
}
