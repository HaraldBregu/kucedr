import { z } from 'zod';
import type { MemoryService } from '../../../../shared/memory_types';
import { tool } from '../tool';

export function memoryTool(memory: MemoryService, sessionId: string) {
	return tool({
		id: 'memory',
		category: 'system',
		name: 'Memory',
		description:
			'Save or delete durable facts in memory, right away and only when the user explicitly asks. action remember saves fact: write it as a short, self-contained sentence about the user, then tell the user exactly what was saved. action forget deletes every fact containing match: pass a distinctive part of the remembered fact, not a single common word, then tell the user exactly which facts were deleted, or that nothing matched.',
		inputSchema: z.object({
			action: z.enum(['remember', 'forget']),
			fact: z.string().min(1).max(2000).optional().describe('remember: the fact to save.'),
			match: z.string().trim().min(3).max(500).optional().describe('forget: text the facts to delete contain.'),
		}),
		execute: async ({ action, fact, match }) => {
			if (action === 'remember') {
				if (!fact) throw new Error('remember needs fact.');
				return { remembered: (await memory.remember(fact, sessionId)).fact };
			}
			if (!match) throw new Error('forget needs match.');
			return { forgotten: (await memory.forget(match)).facts };
		},
	});
}
