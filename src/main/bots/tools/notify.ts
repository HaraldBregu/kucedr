import { z } from 'zod';
import type { Bot } from '../../../shared/bot';
import { DEFAULT_WORKSPACE } from '../../../shared/workspaces_types';
import { tool } from '../../agent/tools/tool';
import type { Tool } from '../../agent/types';
import { emit } from '../../events';

const inputSchema = z.object({
	message: z.string().trim().min(1).max(300).describe('What the user needs to know, in a sentence or two.'),
});

// A bot's own tool: a notification on the user's computer, and a row in the app's activity list.
export function notifyTool(bot: Pick<Bot, 'id' | 'name' | 'workspace'>, session: string): Tool {
	return tool({
		id: 'notify',
		category: 'delegation',
		name: 'Notify user',
		description:
			'Tell the user something they need to know now: a result they asked to hear about, a decision only they can make, or a problem. The user gets a notification on their computer. Finished work needs no notice: the user sees it in the app.',
		inputSchema,
		execute: async (input) => {
			emit('bot.notified', `bot/${bot.id}`, {
				bot: bot.id,
				name: bot.name,
				workspaceId: bot.workspace ?? DEFAULT_WORKSPACE,
				session,
				message: input.message,
			});
			return { notified: true };
		},
	});
}
