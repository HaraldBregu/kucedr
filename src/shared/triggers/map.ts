import type { BotTask, BotTrigger } from '../bot';
import { taskTriggers } from './list';
import { withTriggers } from './set';

// The task with each of its triggers changed, or taken away when change gives none; the task itself when nothing changed.
export function mapTriggers<T extends Pick<BotTask, 'trigger' | 'also'>>(task: T, change: (trigger: BotTrigger) => BotTrigger | undefined): T {
	const triggers = taskTriggers(task);
	const next = triggers.map(change);
	if (next.every((trigger, index) => trigger === triggers[index])) return task;
	return withTriggers(
		task,
		next.filter((trigger) => trigger !== undefined)
	) as T;
}
