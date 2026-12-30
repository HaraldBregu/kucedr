import { deviceListener } from '../bots/listeners/device';
import { eventListener } from '../bots/listeners/event';
import { pageListener } from '../bots/listeners/page';
import { taskListener } from '../bots/listeners/task';
import { awaitTask } from './tasks_await';
import { exists } from './tasks_exists';
import { fire } from './tasks_fire';
import { listeners, running } from './tasks_module_state';
import { pageDir } from './tasks_page_dir';
import { requireSchedule } from './tasks_require_schedule';
import { triggerDelay } from './tasks_trigger_delay';
import type { TaskSchedule } from './tasks_types';

export function listen(schedule: TaskSchedule): void {
	const { id, trigger } = schedule;
	listeners.get(id)?.();
	listeners.delete(id);
	if (!trigger || trigger.kind === 'start') return;
	const owner = { id, workspace: schedule.workspaceId };
	const task = { id, text: schedule.prompt };
	const start = (detail?: string, chain?: readonly string[]): boolean =>
		exists(id) &&
		!running.has(id) &&
		triggerDelay(0, requireSchedule(id).lastRun?.at, Date.now()) === 0 &&
		fire(id, trigger.kind, undefined, undefined, detail, chain) === 'started';
	const closes =
		trigger.kind === 'event'
			? [eventListener(owner, trigger, start)]
			: trigger.kind === 'device'
				? [deviceListener(owner, trigger, start, false, task)]
				: trigger.kind === 'page'
					? [pageListener({ ...owner, name: schedule.name, pages: pageDir() }, trigger, start, false, task)]
					: [taskListener(owner, trigger, start, false, task), awaitTask(owner, trigger, start)];
	listeners.set(id, () => {
		for (const close of closes) close?.();
	});
}
