import { z } from 'zod';
import { AgentChannels } from '../../../../shared/ipc_channels_definitions';
import { listBots } from '../../../bots/list';
import { listenBots } from '../../../bots/listen';
import { updateBot } from '../../../bots/update';
import { currentWorkspace } from '../../../workspaces/current';
import { sendToWorkspace } from '../../../workspaces/send';
import { tool } from '../tool';
import type { Tool } from '../../types';
import { botProperties } from './manage';

const inputSchema = z.object({
	action: z.enum(['show', 'set']),
	goal: z
		.string()
		.max(4000)
		.optional()
		.describe('set: the task you do on your own in the background, written in full because nobody is there to explain it. Empty clears it with its schedule and trigger.'),
	schedule: botProperties.shape.schedule,
	trigger: botProperties.shape.trigger,
});

// A bot's own tool, in a chat with the user only: reads and sets the task it does in the background and what starts it.
// Its tools, model and prompt stay the user's to change, so a bot cannot give itself more than it was given.
export function setupTool(botId: string): Tool {
	return tool({
		id: 'setup',
		category: 'delegation',
		name: 'Setup',
		description:
			'Read and change your own background work: the one task you do by yourself, the schedule that starts it and the trigger that starts it. action show returns them with your last runs. action set changes only the fields you give, and only when the user asked for it. The task then runs in a chat of its own where nobody can answer, with the tools you have.',
		inputSchema,
		execute: async ({ action, goal, schedule, trigger }) => {
			const find = () => {
				const found = listBots().find((bot) => bot.id === botId);
				if (!found) throw new Error(`${action}: this bot no longer exists.`);
				return found;
			};
			if (action === 'set') {
				const { id, createdAt: _createdAt, workspace: _workspace, status: _status, runs: _runs, ...current } = find();
				const cleared = goal !== undefined && !goal.trim();
				updateBot(id, {
					...current,
					goal: goal ?? current.goal,
					schedule: cleared ? '' : (schedule ?? current.schedule),
					trigger: cleared || trigger?.kind === 'none' ? undefined : (trigger ?? current.trigger),
				});
				listenBots();
				sendToWorkspace(currentWorkspace().id, AgentChannels.sessionsChanged);
			}
			const bot = find();
			return {
				goal: bot.goal ?? null,
				schedule: bot.schedule ?? null,
				trigger: bot.trigger ?? null,
				runs: (bot.runs ?? []).slice(0, 5).map(({ at, trigger, error }) => ({ at, trigger, ...(error ? { error } : {}) })),
			};
		},
	});
}
