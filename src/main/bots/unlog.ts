import type { MemoryService } from '../../shared/memory_types';
import { LOGGED } from '../memory/unlogged';

export async function unlogSession(memory: MemoryService, sessionId: string): Promise<void> {
	const source = sessionId.toLowerCase();
	for (const entry of await memory.list())
		if (entry.source === source && entry.fact.startsWith(LOGGED)) await memory.forget(entry.id);
}
