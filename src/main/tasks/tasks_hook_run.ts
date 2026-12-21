import { exists } from './tasks_exists';
import { fire } from './tasks_fire';
import { hookAnswer } from './tasks_hook_answer';
import { runners, type HookAnswer } from './tasks_hook_state';
import { running } from './tasks_module_state';
import { requireSchedule } from './tasks_require_schedule';
import { triggerDelay } from './tasks_trigger_delay';

export function hookRun(id: string, body: string): HookAnswer | Promise<HookAnswer> {
	const other = runners.get(id);
	if (other) return other(body);
	if (!exists(id)) return 404;
	if (running.has(id) || triggerDelay(0, requireSchedule(id).lastRun?.at, Date.now()) > 0) return 429;
	try {
		return hookAnswer(fire(id, 'webhook', undefined, body));
	} catch {
		console.warn('[Task]', `Schedule ${id} webhook run failed to start.`);
		return 500;
	}
}
