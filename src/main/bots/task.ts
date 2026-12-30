import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BOT_COMMAND_MAX, BOT_FOLDER_MAX, BOT_TASK_MAX, BOT_URL_MAX, type BotTask, type BotTaskInput } from '../../shared/bot';
import { MODEL_REASONING_EFFORTS } from '../../shared/agent_types';
import { CODING_THINKING_LEVELS } from '../../shared/coding_types';
import { codingHarnesses } from '../coding/harnesses';
import { hookOpen } from '../tasks/tasks_hook_open';
import { hookSeal } from '../tasks/tasks_hook_seal';
import { hookToken } from '../tasks/tasks_hook_token';
import { MIN_TASK_INTERVAL_MINUTES } from '../tasks/tasks_limits';
import { normalizeCron } from '../tasks/tasks_normalize_cron';
import { triggerFolder } from '../tasks/tasks_trigger_folder';
import { currentWorkspace } from '../workspaces/current';
import { listBots } from './list';
import { workspaceBots } from './workspace';
import { phrase } from '../phrase';

// One background task as it is saved: trimmed, with an id and a trigger that can be listened for. folder: the bot's own.
export function checkTask(input: BotTaskInput, folder?: string): BotTask {
	const text = typeof input?.text === 'string' ? input.text.trim() : '';
	if (!text || text.length > BOT_TASK_MAX) throw new Error(phrase('taskText'));
	const { trigger, harness, model, effort } = input;
	if (
		harness !== undefined &&
		(!codingHarnesses().some((entry) => entry.info.id === harness?.id) ||
			(harness.modelId !== undefined && typeof harness.modelId !== 'string') ||
			(harness.effort !== undefined && !CODING_THINKING_LEVELS.includes(harness.effort)) ||
			(harness.toolMode !== undefined && harness.toolMode !== 'coding' && harness.toolMode !== 'auto'))
	)
		throw new Error(phrase('taskHarness', { value: codingHarnesses().map((entry) => entry.info.id).join(', ') }));
	if ((model !== undefined && (typeof model?.providerId !== 'string' || typeof model.modelId !== 'string')) || (effort !== undefined && !MODEL_REASONING_EFFORTS.includes(effort)))
		throw new Error('Invalid background task model.');
	if (harness && model) throw new Error(phrase('taskEngine'));
	if (effort && !model) throw new Error(phrase('taskEffort'));
	const own = harness
		? { harness: { id: harness.id, ...(harness.modelId ? { modelId: harness.modelId } : {}), ...(harness.effort ? { effort: harness.effort } : {}), ...(harness.toolMode ? { toolMode: harness.toolMode } : {}) } }
		: model?.providerId && model.modelId
			? { model: { providerId: model.providerId, modelId: model.modelId }, ...(effort ? { effort } : {}) }
			: {};
	const id = typeof input.id === 'string' && input.id ? input.id : randomUUID();
	if (trigger === undefined) return { id, text, ...own };
	const owner = listBots().find((bot) => bot.tasks?.some((task) => task.id === id));
	const stored = owner?.tasks?.find((task) => task.id === id);
	if (trigger.kind === 'start') return { id, text, ...own, trigger: { kind: 'start' } };
	if (trigger.kind === 'schedule') {
		const cron = typeof trigger.cron === 'string' ? normalizeCron(trigger.cron) : '';
		if (!cron) throw new Error(phrase('taskCron'));
		return { id, text, ...own, trigger: stored?.trigger?.kind === 'schedule' && stored.trigger.cron === cron ? stored.trigger : { kind: 'schedule', cron, since: new Date().toISOString() } };
	}
	if (trigger.kind === 'webhook') {
		// The secret is the app's to set: the one the task was saved with stays while it can still be read, and one that comes in is not taken.
		return { id, text, ...own, trigger: { kind: 'webhook' }, hook: stored?.hook && hookOpen(stored.hook) ? stored.hook : hookSeal(hookToken()) };
	}
	if (trigger.kind === 'page') {
		const url = typeof trigger.url === 'string' && trigger.url.length <= BOT_URL_MAX && URL.canParse(trigger.url) ? new URL(trigger.url) : undefined;
		if ((url?.protocol !== 'http:' && url?.protocol !== 'https:') || !Number.isInteger(trigger.minutes) || trigger.minutes < MIN_TASK_INTERVAL_MINUTES || trigger.minutes > 1440)
			throw new Error(phrase('taskPage'));
		return { id, text, ...own, trigger: { kind: 'page', url: url.toString(), minutes: trigger.minutes } };
	}
	if (trigger.kind === 'event') {
		const { outcome, bot: wanted } = trigger;
		const command = trigger.command?.trim();
		if (
			(outcome !== undefined && outcome !== 'done' && outcome !== 'failed' && outcome !== 'command') ||
			(command && (outcome !== 'command' || command.length > BOT_COMMAND_MAX))
		)
			throw new Error('Invalid background task trigger.');
		// The bot tools name a bot, the form sends its id.
		const bot =
			!wanted || (stored?.trigger?.kind === 'event' && stored.trigger.bot === wanted)
				? wanted
				: workspaceBots(currentWorkspace().id).find((item) => item.id === wanted || item.name.toLowerCase() === wanted.toLowerCase())?.id;
		if (wanted && !bot) throw new Error(phrase('taskBotMissing'));
		return { id, text, ...own, trigger: { kind: 'event', ...(bot ? { bot } : {}), ...(outcome ? { outcome } : {}), ...(command ? { command } : {}) } };
	}
	if (trigger.kind === 'task') {
		if (typeof trigger.task !== 'string' || !trigger.task || (trigger.on !== 'start' && trigger.on !== 'end')) throw new Error('Invalid background task trigger.');
		if (trigger.task === id) throw new Error(phrase('taskWaitsSelf'));
		return { id, text, ...own, trigger: { kind: 'task', task: trigger.task, on: trigger.on } };
	}
	if (trigger.kind === 'device') {
		if (!['wake', 'unlock', 'online', 'battery'].includes(trigger.on)) throw new Error('Invalid background task trigger.');
		return { id, text, ...own, trigger: { kind: 'device', on: trigger.on } };
	}
	if (trigger.kind !== 'files' || typeof trigger.folder !== 'string' || trigger.folder.length > BOT_FOLDER_MAX)
		throw new Error('Invalid background task trigger.');
	if (stored?.trigger?.kind === 'files' && stored.trigger.folder === trigger.folder && owner?.folder === folder) return { id, text, ...own, trigger: stored.trigger };
	const root = folder ?? currentWorkspace().files;
	try {
		return { id, text, ...own, trigger: { kind: 'files', folder: path.relative(fs.realpathSync(root), triggerFolder(root, trigger.folder)) } };
	} catch (error) {
		throw new Error(error instanceof Error && !('code' in error) ? error.message : phrase('taskTriggerFolderMissing', { root }), { cause: error });
	}
}
