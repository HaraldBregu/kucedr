import { z } from 'zod';
import { terminalPrograms } from '../../../shared/terminal';
import { tool } from '../../agent/tools/tool';
import type { Tool } from '../../agent/types';
import type { BotJobs } from './delegate';

// A bot's own tool, on a model or a coding agent: terminals where a coding agent's program works as the bot.
export function terminalTool(jobs: BotJobs): Tool {
	return tool({
		id: 'terminal',
		category: 'delegation',
		name: 'Terminal',
		description: "Open a terminal where a coding agent's own program does a task as you, go on in one you opened, or stop its work.",
		inputSchema: z.object({
			action: z.enum(['open', 'stop']),
			agent: z.enum(terminalPrograms).optional().describe('open: the coding agent whose program runs in a new terminal; left out with session, which keeps its own.'),
			text: z.string().trim().min(1).optional().describe('open: the full task, or with session the answer or what to do next.'),
			session: z.string().optional().describe('open: a terminal you opened before, to go on in it; stop: the terminal whose work stops.'),
		}),
		execute: async ({ action, agent, text, session }) => {
			if (action === 'stop') {
				if (!session) throw new Error('terminal stop: session is required.');
				return { stopped: jobs.close(session) };
			}
			if (!text) throw new Error('terminal open: text is required.');
			const { session: opened, status } = jobs.open(agent, text, session);
			return { session: opened, status };
		},
	});
}
