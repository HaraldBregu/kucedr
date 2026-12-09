import { activate } from './tasks_activate';
import { getSchedule } from './tasks_get_schedule';
import { hookSeal } from './tasks_hook_seal';
import { hookRun } from './tasks_hook_run';
import { serveHooks } from './tasks_hook_serve';
import { hooks } from './tasks_hook_state';
import { hookToken } from './tasks_hook_token';
import { unscheduleJob } from './tasks_unschedule_job';
import { update } from './tasks_update';

export async function generateHook(
	scheduleId: string
): Promise<{ token: string; port?: number }> {
	getSchedule(scheduleId);
	const token = hookToken();
	unscheduleJob(scheduleId);
	activate(update(scheduleId, { webhook: { token: hookSeal(token) }, updatedAt: new Date().toISOString() }));
	return { token, ...(hooks.has(scheduleId) ? { port: await serveHooks(hookRun) } : {}) };
}
