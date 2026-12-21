import { randomUUID } from 'node:crypto';
import type { TaskQueue, TaskQueueRequest } from './tasks_types';

const MAX_ITEMS = 100;
const MAX_ITEM_CHARS = 2000;
const MAX_RETRIES = 5;

export function normalizeQueue(request: TaskQueueRequest | null, current?: TaskQueue): TaskQueue | undefined {
	if (request === null) return undefined;
	const { items, retries, clearDead } = request;
	if (
		!Array.isArray(items) ||
		items.length > MAX_ITEMS ||
		items.some((text) => typeof text !== 'string' || text.length > MAX_ITEM_CHARS) ||
		(retries !== undefined && !(Number.isInteger(retries) && retries >= 0 && retries <= MAX_RETRIES))
	) {
		throw new Error('Task queue is invalid.');
	}
	const pending = [...(current?.items ?? [])];
	return {
		items: items
			.map((text) => text.trim())
			.filter(Boolean)
			.map((text) => {
				const index = pending.findIndex((item) => item.text === text);
				return index === -1 ? { id: randomUUID(), text, attempts: 0 } : pending.splice(index, 1)[0]!;
			}),
		dead: clearDead ? [] : (current?.dead ?? []),
		...(retries === undefined ? {} : { retries }),
	};
}
