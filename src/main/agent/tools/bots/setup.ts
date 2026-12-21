import { z } from 'zod';
import { AgentChannels } from '../../../../shared/ipc_channels_definitions';
import { BOT_TASK_MAX, type BotTaskInput } from '../../../../shared/bot';
import { listBots } from '../../../bots/list';
import { listenBots } from '../../../bots/listen';
import { updateBot } from '../../../bots/update';
import { currentWorkspace } from '../../../workspaces/current';
import { sendToWorkspace } from '../../../workspaces/send';
import { tool } from '../tool';
import type { Tool } from '../../types';
import { shownTasks } from './shown';
import { triggerSchema } from './trigger';

const inputSchema = z.object({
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
		.union([triggerSchema, z.object({ kind: z.literal('none') })])
		.optional()
		.describe('add, change: what starts the task. none, or left out on add: only the user starts it.'),
});

// A bot's own tool, in a chat with the user only: reads and changes the background tasks it does by itself.
// Its tools, model and description stay the user's to change, so a bot cannot give itself more than it was given.
export function setupTool(botId: string): Tool {
	return tool({
		id: 'setup',
		category: 'delegation',
		name: 'Setup',
		description:
			'Read and change your own background tasks: the work you do by yourself, each with what starts it. action show lists them with their ids and your last runs. action add makes one from text and trigger; action change sets the given text or trigger of the task with that id; action remove deletes it. Change them only when the user asked for it. Each task runs in a chat of its own where nobody can answer, with the tools you have, and one at a time.',
		inputSchema,
		execute: async ({ action, id, text, trigger }) => {
			const find = () => {
				const found = listBots().find((bot) => bot.id === botId);
				if (!found) throw new Error(`${action}: this bot no longer exists.`);
				return found;
			};
			if (action !== 'show') {
				const { id: _id, createdAt: _createdAt, workspace: _workspace, status: _status, runs: _runs, tasks = [], ...current } = find();
				const starts = trigger && trigger.kind !== 'none' ? { trigger } : {};
				let next: BotTaskInput[];
				if (action === 'add') {
					if (!text) throw new Error('add: text is required.');
					next = [...tasks, { text, ...starts }];
				} else {
					const task = tasks.find((item) => item.id === id);
					if (!task) throw new Error(`${action}: no task has the id "${id ?? ''}". Use action show.`);
					next =
						action === 'remove'
							? tasks.filter((item) => item !== task)
							: tasks.map((item) =>
									item === task ? { id: task.id, text: text ?? task.text, ...(task.harness ? { harness: task.harness } : {}), ...(task.model ? { model: task.model, ...(task.effort ? { effort: task.effort } : {}) } : {}), ...(trigger ? starts : task.trigger ? { trigger: task.trigger } : {}) } : item
								);
				}
				updateBot(botId, { ...current, tasks: next });
				listenBots();
				sendToWorkspace(currentWorkspace().id, AgentChannels.sessionsChanged);
			}
			const bot = find();
			return {
				tasks: shownTasks(bot.tasks),
				runs: (bot.runs ?? []).slice(0, 5).map(({ at, task, trigger: by, error }) => ({ at, ...(task ? { task } : {}), trigger: by, ...(error ? { error } : {}) })),
			};
		},
	});
}
