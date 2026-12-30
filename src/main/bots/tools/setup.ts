import { z } from 'zod';
import { BOT_TASK_MAX } from '../../../shared/bot';
import { listBots } from '../list';
import { tool } from '../../agent/tools/tool';
import type { Tool } from '../../agent/types';
import { retask } from './retask';
import { shownTasks } from './shown';
import { alsoSchema } from '../../tasks/tasks_also_schema';
import { triggerSchema } from '../../tasks/tasks_trigger_schema';

const inputSchema = z.strictObject({
	action: z.enum(['show', 'add', 'change', 'remove']),
	id: z.string().optional().describe('change, remove: the id of the task, from show.'),
	text: z
		.string()
		.trim()
		.min(1)
		.max(BOT_TASK_MAX)
		.optional()
		.describe('add, change: what to do, written in full because nobody is there to explain it.'),
	trigger: z
		.union([triggerSchema, z.strictObject({ kind: z.literal('none') })])
		.optional()
		.describe('add, change: what starts the task. none, or left out on add: it runs only when the user or the main agent starts it. On change, none takes every trigger away.'),
	also: alsoSchema.optional(),
});

// A bot's own tool, in a chat with the user only: reads and changes the background tasks it does by itself.
// Its tools, model and description stay the user's to change, so a bot cannot give itself more than it was given.
export function setupTool(botId: string): Tool {
	return tool({
		id: 'setup',
		category: 'delegation',
		name: 'Setup',
		description:
			'Read and change your own background tasks: the work you do by yourself, each with what starts it. action show lists them with their ids and your last runs. action add makes one from text and trigger, with further triggers under also when more than one thing starts it; action change sets the given text, trigger or also of the task with that id; action remove deletes it. Change them only when the user asked for it. Each task runs in a chat of its own where nobody can answer, with the tools you have, and may run beside your other work.',
		inputSchema,
		execute: async ({ action, id, text, trigger, also }) => {
			if (action === 'add' && !text) throw new Error('add: text is required.');
			if ((action === 'change' || action === 'remove') && !id) throw new Error(`${action}: id is required. Show your tasks to see their ids.`);
			if (action !== 'show')
				retask(botId, action === 'remove' ? { id, remove: true } : { ...(action === 'change' ? { id } : {}), ...(text ? { text } : {}), ...(trigger ? { trigger } : {}), ...(also ? { also } : {}) });
			const bot = listBots().find((item) => item.id === botId);
			if (!bot) throw new Error(`${action}: this bot no longer exists.`);
			return {
				tasks: shownTasks(bot.tasks),
				runs: (bot.runs ?? []).slice(0, 5).map(({ at, task, trigger: by, error }) => ({ at, ...(task ? { task } : {}), trigger: by, ...(error ? { error } : {}) })),
			};
		},
	});
}
