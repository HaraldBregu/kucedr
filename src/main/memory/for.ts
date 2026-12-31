import type { MemoryService } from '../../shared/memory_types';
import type { Workspace } from '../workspaces/types';
import { memories } from './all';
import { createMemory } from './index';

// lead: the workspace whose memory settings this one follows. A bot's memory holds records of its own, and Settings › Memory
// has one set of switches, model and type for the workspace and its bots.
export function memoryFor(workspace: Workspace, lead?: Workspace): MemoryService {
	let memory = memories.get(workspace.memory);
	if (!memory) {
		memory = createMemory(workspace, lead && (() => memoryFor(lead).getConfig()));
		memories.set(workspace.memory, memory);
		void memory.start().catch(() => undefined);
	}
	return memory;
}
