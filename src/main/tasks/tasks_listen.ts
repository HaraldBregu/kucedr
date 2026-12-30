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
import { signals } from './tasks_signals';
import { triggerDelay } from './tasks_trigger_delay';
import type { TaskSchedule, TaskStart } from './tasks_types';

export function listen(schedule: TaskSchedule): void {
	const { id } = schedule;
	listeners.get(id)?.();
	listeners.delete(id);
	const waited = signals(schedule).filter((trigger) => trigger.kind !== 'start');
	if (!waited.length) return;
	const owner = { id, workspace: schedule.workspaceId };
	const task = { id, text: schedule.prompt };
	const open = (trigger: Exclude<TaskStart, { kind: 'start' }>): ((() => void) | undefined)[] => {
		const start = (detail?: string, chain?: readonly string[]): boolean =>
			exists(id) &&
			!running.has(id) &&
			triggerDelay(0, requireSchedule(id).lastRun?.at, Date.now()) === 0 &&
			fire(id, trigger.kind, undefined, undefined, detail, chain) === 'started';
		if (trigger.kind === 'event') return [eventListener(owner, trigger, start)];
		if (trigger.kind === 'device') return [deviceListener(owner, trigger, start, false, task)];
		if (trigger.kind === 'page') return [pageListener({ ...owner, name: schedule.name, pages: pageDir() }, trigger, start, false, task)];
		return [taskListener(owner, trigger, start, false, task), awaitTask(owner, trigger, start)];
	};
	const closes = waited.flatMap(open);
	listeners.set(id, () => {
		for (const close of closes) close?.();
	});
}
