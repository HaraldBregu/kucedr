import type { BotTrigger } from '@shared/bot';
import { taskStarts } from './starts';

// The first of what starts a task, for its icon.
export function taskStart(task: Parameters<typeof taskStarts>[0]): BotTrigger | undefined {
	return taskStarts(task)[0];
}
