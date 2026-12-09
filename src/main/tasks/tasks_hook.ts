import { hookDigest } from './tasks_hook_digest';
import { hookOpen } from './tasks_hook_open';
import { hookRun } from './tasks_hook_run';
import { serveHooks } from './tasks_hook_serve';
import { hooks } from './tasks_hook_state';
import type { TaskSchedule } from './tasks_types';

export function hook(schedule: TaskSchedule): void {
	if (!schedule.webhook) return;
	const token = hookOpen(schedule.webhook.token);
	if (!token) {
		console.warn('[Task]', `Schedule ${schedule.id} webhook not started: its token cannot be read.`);
		return;
	}
	hooks.set(schedule.id, hookDigest(token));
	serveHooks(hookRun).catch(() => {
		console.warn('[Task]', 'The webhook listener could not start.');
	});
}
