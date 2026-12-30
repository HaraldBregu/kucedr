import type { Bot } from '../../shared/bot';
import { mapTriggers } from '../../shared/triggers/map';
import { triggerFolder } from '../tasks/tasks_trigger_folder';
import { currentWorkspace } from '../workspaces/current';
import { withinWorkspace } from '../workspaces/within';
import { checkFolder } from './folder';

const holds = (check: () => unknown): boolean => {
	try {
		check();
		return true;
	} catch {
		return false;
	}
};

export function placeBot({ folder, ...bot }: Bot, target: string): Bot {
	return withinWorkspace(target, () => {
		const kept = folder && holds(() => checkFolder(folder)) ? folder : undefined;
		const root = kept ?? currentWorkspace().files;
		return {
			...bot,
			...(kept ? { folder: kept } : {}),
			...(bot.tasks
				? {
						tasks: bot.tasks.map((task) =>
							mapTriggers(task, (trigger) => (trigger.kind === 'files' && !holds(() => triggerFolder(root, trigger.folder)) ? undefined : trigger))
						),
					}
				: {}),
		};
	});
}
