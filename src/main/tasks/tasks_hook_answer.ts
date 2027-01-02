import type { TaskFired } from './tasks_fire';
import type { HookAnswer } from './tasks_hook_state';

export function hookAnswer(fired: TaskFired, now = new Date()): HookAnswer {
	if (fired === 'started') return 202;
	if (fired === 'missing') return 404;
	if (fired === 'unavailable') return { status: 503, json: { reason: fired } };
	if (fired === 'empty' || fired === 'disabled') return { status: 409, json: { reason: fired } };
	const month = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
	return {
		status: 429,
		json: { reason: fired },
		retryAfter: fired === 'held' ? Math.ceil((month - now.getTime()) / 1000) : 60,
	};
}
