import type { TaskQueue } from './tasks_types';

export const DEFAULT_QUEUE_RETRIES = 2;
const MAX_DEAD = 50;

export function settleQueue(queue: TaskQueue, itemId: string, error: string | undefined): TaskQueue {
	const item = queue.items.find((candidate) => candidate.id === itemId);
	if (!item) return queue;
	const items = queue.items.filter((candidate) => candidate !== item);
	if (!error) return { ...queue, items };
	const failed = { ...item, attempts: item.attempts + 1, error };
	if (failed.attempts <= (queue.retries ?? DEFAULT_QUEUE_RETRIES)) {
		return { ...queue, items: queue.items.map((candidate) => (candidate === item ? failed : candidate)) };
	}
	return { ...queue, items, dead: [failed, ...queue.dead].slice(0, MAX_DEAD) };
}
