import { rmSync } from 'node:fs';
import path from 'node:path';
import type { Bot, BotInput } from '../../shared/bot';
import { checkBot } from './check';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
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
						return since && kept.trigger?.kind === 'schedule' ? { ...kept, trigger: { ...kept.trigger, since } } : kept;
					}),
				}
			: {}),
		id,
		...(current.status ? { status: current.status } : {}),
		...(current.runs ? { runs: current.runs } : {}),
		...(current.workspace ? { workspace: current.workspace } : {}),
		createdAt: current.createdAt,
	};
	if (bot.tasks?.some((task) => task.trigger?.kind === 'event' && task.trigger.bot === id))
		throw new Error(phrase('botWaitsSelf'));
	if (nameTaken(bots, current.workspace ?? DEFAULT_WORKSPACE, bot.name, id))
		throw new Error(phrase('botNameTaken', { name: bot.name }));
	const saved = untask(bots.map((item) => (item.id === id ? bot : item)));
	botStore().set('bots', saved);
	for (const { id: task, trigger } of current.tasks ?? [])
		if (trigger?.kind === 'page' && bot.tasks?.find((item) => item.id === task)?.trigger?.kind !== 'page')
			rmSync(path.join(botPages(current), `${task}.json`), { force: true });
	return saved.find((item) => item.id === id) ?? bot;
}
