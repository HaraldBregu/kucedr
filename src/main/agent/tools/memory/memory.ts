import { z } from 'zod';
import { MEMORY_FACT_MAX_LENGTH, type MemoryService } from '../../../../shared/memory_types';
import { tool } from '../tool';

export function memoryTool(memory: MemoryService, sessionId: string) {
	return tool({
		id: 'memory',
		category: 'system',
		name: 'Memory',
		description:
			'Look up, save or delete durable facts about the user. action search returns the saved facts and chat summaries that share words with query, each with the day it was saved: use it whenever the memory in your system prompt may lack or predate what you need. Use the other two only when the user explicitly asks. action remember saves fact: write it as one short, self-contained sentence, then tell the user exactly what was saved. action forget deletes every fact containing match as whole words: pass a distinctive part of the fact, not a single common word or a part of a word, then tell the user exactly which facts were deleted, or that nothing matched.',
		inputSchema: z.object({
			action: z.enum(['search', 'remember', 'forget']),
			query: z.string().trim().min(3).max(500).optional().describe('search: words the facts contain.'),
			fact: z.string().min(1).max(MEMORY_FACT_MAX_LENGTH).optional().describe('remember: the fact to save.'),
			match: z.string().trim().min(3).max(500).optional().describe('forget: text the facts to delete contain.'),
		}),
		execute: async ({ action, query, fact, match }) => {
			if (action === 'search') {
				if (!query) throw new Error('search needs query.');
				return { found: (await memory.search(query)).split('\n').filter(Boolean) };
			}
			if (action === 'remember') {
				if (!fact) throw new Error('remember needs fact.');
				return { remembered: (await memory.remember(fact, sessionId)).fact };
			}
			if (!match) throw new Error('forget needs match.');
			return { forgotten: (await memory.forget(match)).facts };
		},
	});
}
