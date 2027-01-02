import { z } from 'zod';
import { tool } from '../../agent/tools/tool';
import type { Tool } from '../../agent/types';
import type { BotJobs } from './delegate';

const inputSchema = z.object({
	question: z.string().trim().min(1).describe('What you need to know or be allowed, with what you will do with the answer.'),
});

// Only for a bot working on a task the main agent or another bot handed it.
export function callerTool(jobs: BotJobs): Tool {
	return tool({
		id: 'caller',
		category: 'delegation',
		name: 'Ask caller',
		description:
			'Ask whoever handed you this task a question, or for permission before something you should not decide alone. After calling it, end your turn with a short note of where you stopped; the answer arrives as your next message.',
		inputSchema,
		execute: async (input) => {
			jobs.ask(input.question);
			return { asked: true };
		},
	});
}
