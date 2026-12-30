import type { Bot, BotTaskInput, BotTrigger } from '../../../shared/bot';
import { taskTriggers } from '../../../shared/triggers/list';
import { withTriggers } from '../../../shared/triggers/set';
import { AgentChannels } from '../../../shared/ipc_channels_definitions';
import { DEFAULT_WORKSPACE } from '../../../shared/workspaces_types';
import { sendToWorkspace } from '../../workspaces/send';
import { withinWorkspace } from '../../workspaces/within';
import { listBots } from '../list';
import { listenBots } from '../listen';
import { updateBot } from '../update';

// One background task to add, change or delete. Without id it is new; with one, only what is given changes, and a trigger of
// kind none takes all the task's triggers away.
export type TaskChange = Partial<Omit<BotTaskInput, 'trigger'>> & { readonly trigger?: BotTrigger | { readonly kind: 'none' }; readonly remove?: boolean };

export function retask(botId: string, { remove, trigger, also, ...change }: TaskChange): Bot {
	const bot = listBots().find((item) => item.id === botId);
	if (!bot) throw new Error('This bot no longer exists.');
	const tasks = bot.tasks ?? [];
	const task = tasks.find((item) => item.id === change.id);
	if ((change.id !== undefined || remove) && !task) throw new Error(`${bot.name} has no background task with the id "${change.id ?? ''}".`);
	const { trigger: before, also: further, ...kept } = task ?? {};
	const first = trigger ?? before;
	const starts = taskTriggers({ trigger: first?.kind === 'none' ? undefined : first, also: also ?? (first?.kind === 'none' ? [] : further) });
	const settings: BotTaskInput = {
		text: '',
		...kept,
		// Another model does not take over the effort picked for the one before it, and a task runs on a model or on a coding agent.
		...(change.model ? { effort: undefined, harness: undefined } : {}),
		...(change.harness ? { model: undefined, effort: undefined } : {}),
		...change,
		...(change.harness && task?.harness ? { harness: { toolMode: task.harness.toolMode, ...change.harness } } : {}),
	};
	const next: BotTaskInput = withTriggers(settings, starts);
	const workspace = bot.workspace ?? DEFAULT_WORKSPACE;
	const saved = withinWorkspace(workspace, () =>
		updateBot(botId, { ...bot, tasks: remove ? tasks.filter((item) => item !== task) : task ? tasks.map((item) => (item === task ? next : item)) : [...tasks, next] })
	);
	listenBots();
	sendToWorkspace(workspace, AgentChannels.sessionsChanged);
	return saved;
}
