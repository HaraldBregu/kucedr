import { randomUUID } from 'node:crypto';
import type { Bot, BotInput } from '../../shared/bot';
import { checkBot } from './check';
import { botStore } from './store';
import { nameTaken } from './taken';
import { currentWorkspace } from '../workspaces/current';
import { phrase } from '../phrase';

export function createBot(input: BotInput): Bot {
	const bots = botStore().get('bots');
	const workspace = currentWorkspace().id;
	const checked = checkBot(input);
	const bot: Bot = {
		...checked,
		// A copy of a bot keeps the tasks paused that the user had paused.
		...(checked.tasks ? { tasks: checked.tasks.map((task, index) => (task.trigger && input.tasks?.[index]?.paused === true ? { ...task, paused: true as const } : task)) } : {}),
		id: randomUUID(),
		workspace,
		createdAt: new Date().toISOString(),
	};
	if (nameTaken(bots, workspace, bot.name)) throw new Error(phrase('botNameTaken', { name: bot.name }));
	botStore().set('bots', [...bots, bot]);
	return bot;
}
