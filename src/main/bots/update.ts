import type { Bot, BotInput } from '../../shared/bot';
import { taskTriggers } from '../../shared/triggers/list';
import { mapTriggers } from '../../shared/triggers/map';
import { checkBot } from './check';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { dropPages } from './drop_pages';
import { botPages } from './pages';
import { botStore } from './store';
import { nameTaken } from './taken';
import { untask } from './untask';
import { phrase } from '../phrase';

export function updateBot(id: string, input: BotInput): Bot {
	const bots = botStore().get('bots');
	const current = bots.find((bot) => bot.id === id);
	if (!current) throw new Error(phrase('botNotFound'));
	const checked = checkBot(input, current.folder);
	// Only the user's pause and resume change which tasks are paused, not a save of the bot; one that no longer starts by itself is not.
	const paused = new Set(current.tasks?.filter((task) => task.paused).map((task) => task.id));
	// Switched on again, its schedules count from now: a time that came while it was off is not caught up at the next start.
	const since = current.disabled && !checked.disabled ? new Date().toISOString() : undefined;
	const bot: Bot = {
		...checked,
		...(checked.tasks
			? {
					tasks: checked.tasks.map((task) => {
						const kept = paused.has(task.id) && task.trigger ? { ...task, paused: true as const } : task;
						const woken = !task.disabled && current.tasks?.find((item) => item.id === task.id)?.disabled ? new Date().toISOString() : undefined;
						return since || woken ? mapTriggers(kept, (trigger) => (trigger.kind === 'schedule' ? { ...trigger, since: since ?? woken } : trigger)) : kept;
					}),
				}
			: {}),
		id,
		...(current.status ? { status: current.status } : {}),
		...(current.runs ? { runs: current.runs } : {}),
		...(current.workspace ? { workspace: current.workspace } : {}),
		createdAt: current.createdAt,
	};
	if (bot.tasks?.flatMap(taskTriggers).some((trigger) => trigger.kind === 'event' && trigger.bot === id))
		throw new Error(phrase('botWaitsSelf'));
	if (nameTaken(bots, current.workspace ?? DEFAULT_WORKSPACE, bot.name, id))
		throw new Error(phrase('botNameTaken', { name: bot.name }));
	const saved = untask(bots.map((item) => (item.id === id ? bot : item)));
	botStore().set('bots', saved);
	for (const task of current.tasks ?? [])
		if (taskTriggers(task).some((trigger) => trigger.kind === 'page'))
			dropPages(botPages(current), task.id, taskTriggers(bot.tasks?.find((item) => item.id === task.id) ?? {}));
	return saved.find((item) => item.id === id) ?? bot;
}
