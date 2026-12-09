import { closeHooks } from './tasks_hook_close';
import { hits, hooks } from './tasks_hook_state';

export function unhook(scheduleId: string): void {
	hooks.delete(scheduleId);
	hits.delete(scheduleId);
	if (hooks.size === 0) closeHooks();
}
