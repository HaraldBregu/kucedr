import type { Bot } from '../../shared/bot';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';

export function untask(bots: readonly Bot[]): Bot[] {
	const place = new Map(bots.flatMap((bot) => (bot.tasks ?? []).map((task) => [task.id, bot.workspace ?? DEFAULT_WORKSPACE] as const)));
	return bots.map((bot) => {
		if (!bot.tasks) return bot;
		return {
			...bot,
			tasks: bot.tasks.map((task) => {
				if (task.trigger?.kind !== 'task' || place.get(task.trigger.task) === (bot.workspace ?? DEFAULT_WORKSPACE)) return task;
				const { trigger: _trigger, ...rest } = task;
				return rest;
			}),
		};
	});
}
