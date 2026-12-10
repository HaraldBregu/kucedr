import { flushTail } from './flush';
import { liveRuns, pendingTails } from './state';

const GAP_MS = 2_000;
const MAX_BYTES = 16_384;

export function noteOutput(id: string, chunk: string): void {
	if (!liveRuns.has(id)) return;
	const pending = pendingTails.get(id) ?? { bytes: 0 };
	pending.bytes += Buffer.byteLength(chunk);
	pendingTails.set(id, pending);
	if (pending.bytes >= MAX_BYTES) return flushTail(id);
	if (pending.timer) return;
	pending.timer = setTimeout(() => flushTail(id), GAP_MS);
	pending.timer.unref();
}
