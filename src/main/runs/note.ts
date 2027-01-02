import { flushTail } from './flush';
import { liveRuns, pendingTails } from './state';

const GAP_MS = 2_000;

export function noteOutput(id: string): void {
	if (!liveRuns.has(id) || pendingTails.has(id)) return;
	pendingTails.set(id, setTimeout(() => flushTail(id), GAP_MS).unref());
}
