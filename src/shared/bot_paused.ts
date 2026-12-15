import type { BotRun } from './bot';

// How many failed runs in a row stop a task from starting by itself.
export const BOT_PAUSE_AFTER = 3;

// A task whose last runs all failed waits for the user, so a broken key or model does not open a failed chat at every trigger;
// a run started by hand that works sets it going again.
export function taskPaused(runs: readonly BotRun[] | undefined, task: string): boolean {
	const last = (runs ?? []).filter((run) => run.task === task).slice(0, BOT_PAUSE_AFTER);
	return last.length === BOT_PAUSE_AFTER && last.every((run) => run.error);
}
