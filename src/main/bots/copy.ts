import { randomUUID } from 'node:crypto';
import type { Bot } from '../../shared/bot';
import { mapTriggers } from '../../shared/triggers/map';
import { hookSeal } from '../tasks/tasks_hook_seal';
import { hookToken } from '../tasks/tasks_hook_token';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { resolveWorkspace } from '../workspaces/resolve';
import { withinWorkspace } from '../workspaces/within';
import { checkFolder } from './folder';
import { freeName } from './free';
import { placeBot } from './place';
import { botStore } from './store';
import { untask } from './untask';
import { unwaitBot } from './unwait';
import { phrase } from '../phrase';

// A new bot in the other workspace with the same setup; memory, chats and runs stay with the original.
export function copyBot(id: string, target: string): Bot {
	const bots = botStore().get('bots');
	const bot = bots.find((item) => item.id === id);
	if (!bot) throw new Error(phrase('botNotFound'));
	const { status: _status, runs: _runs, tasks, ...rest } = bot;
	const workspace = resolveWorkspace(target).id;
	const { folder } = bot;
	const ids = new Map((tasks ?? []).map((task) => [task.id, randomUUID()]));
	if (folder) withinWorkspace(workspace, () => checkFolder(folder));
	const copy: Bot = unwaitBot(
		placeBot(
			{
				...rest,
				name: freeName(bots, workspace, bot.name),
				// Its tasks get ids of their own and a webhook a secret of its own, because a web request finds its task by the id.
				...(tasks
					? {
							tasks: tasks.map((task) => ({
								...mapTriggers(task, (trigger) => (trigger.kind === 'task' ? { ...trigger, task: ids.get(trigger.task) ?? trigger.task } : trigger)),
								id: ids.get(task.id)!,
								...(task.hook ? { hook: hookSeal(hookToken()) } : {}),
							})),
						}
					: {}),
				id: randomUUID(),
				workspace,
				createdAt: new Date().toISOString(),
			},
			workspace
		),
		// A task that waits for a bot of another workspace would never start.
		(other) => (bots.find((item) => item.id === other)?.workspace ?? DEFAULT_WORKSPACE) !== workspace
	);
	const saved = untask([...bots, copy]);
	botStore().set('bots', saved);
	return saved.at(-1)!;
}
