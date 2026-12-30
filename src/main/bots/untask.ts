import type { Bot } from '../../shared/bot';
import { mapTriggers } from '../../shared/triggers/map';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';

export function untask(bots: readonly Bot[]): Bot[] {
	const place = new Map(bots.flatMap((bot) => (bot.tasks ?? []).map((task) => [task.id, bot.workspace ?? DEFAULT_WORKSPACE] as const)));
	return bots.map((bot) => {
		if (!bot.tasks) return bot;
		return {
			...bot,
			tasks: bot.tasks.map((task) =>
				mapTriggers(task, (trigger) => (trigger.kind !== 'task' || place.get(trigger.task) === (bot.workspace ?? DEFAULT_WORKSPACE) ? trigger : undefined))
			),
		};
	});
}
