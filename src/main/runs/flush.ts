import { liveRuns, pendingTails } from './state';
import { saveTail } from './tail';

export function flushTail(id: string): void {
	const pending = pendingTails.get(id);
	if (!pending) return;
	clearTimeout(pending.timer);
	pendingTails.delete(id);
	const live = liveRuns.get(id);
	if (live) saveTail(id, live);
}
