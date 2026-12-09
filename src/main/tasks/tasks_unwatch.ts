import { unhook } from './tasks_unhook';
import { ended, watchers } from './tasks_module_state';

export function unwatch(scheduleId: string): void {
	watchers.get(scheduleId)?.close();
	watchers.delete(scheduleId);
	ended.delete(scheduleId);
	unhook(scheduleId);
}
