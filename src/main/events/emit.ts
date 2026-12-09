import { randomUUID } from 'node:crypto';
import type { WorkEvent, WorkEventPayloads, WorkEventType } from '../../shared/event_types';
import { appendEvent } from './append';
import { applyEvent } from './apply';
import { board } from './board';
import { eventListeners } from './state';

export function emit<T extends WorkEventType>(
	type: T,
	source: string,
	payload: WorkEventPayloads[T]
): void {
	const event = {
		id: `evt_${randomUUID()}`,
		type,
		ts: new Date().toISOString(),
		source,
		schema: 1,
		payload,
	} as WorkEvent;
	const entries = board();
	appendEvent(event);
	applyEvent(entries, event);
	for (const listener of eventListeners) listener(event);
}
