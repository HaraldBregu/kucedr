import { liveRuns, pendingTails } from './state';
import { saveTail } from './tail';

export function flushTail(id: string): void {
	const timer = pendingTails.get(id);
	if (!timer) return;
	clearTimeout(timer);
	pendingTails.delete(id);
	const live = liveRuns.get(id);
	if (live) saveTail(id, live);
}
