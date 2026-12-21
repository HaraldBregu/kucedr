import type { WorkEventPayloads } from '../../shared/event_types';
import { emit } from './emit';
import { lastEmitted } from './state';

const GAP_MS = 2_000;
const MAX_SOURCES = 500;

export function emitLimited<T extends 'task.progress' | 'tool.called' | 'tool.denied'>(
	type: T,
	source: string,
	payload: WorkEventPayloads[T]
): void {
	const key = `${type}:${source}`;
	const now = Date.now();
	const last = lastEmitted.get(key);
	if (last && now - last.at < GAP_MS) {
		last.skipped += 1;
		return;
	}
	lastEmitted.delete(key);
	lastEmitted.set(key, { at: now, skipped: 0 });
	if (lastEmitted.size > MAX_SOURCES) lastEmitted.delete(lastEmitted.keys().next().value as string);
	emit(type, source, last?.skipped ? { ...payload, skipped: last.skipped } : payload);
}
