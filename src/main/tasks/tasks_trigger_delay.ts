import { MIN_TASK_INTERVAL_MINUTES } from './tasks_limits';

export function triggerDelay(quietMs: number, lastRunAt: string | undefined, now: number): number {
	const last = lastRunAt ? Date.parse(lastRunAt) : Number.NaN;
	const wait = Number.isNaN(last) ? 0 : last + MIN_TASK_INTERVAL_MINUTES * 60_000 - now;
	return Math.max(quietMs, wait);
}
