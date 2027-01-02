import fs from 'node:fs';
import path from 'node:path';
import { BOT_COMMAND_MAX, BOT_FOLDER_MAX, BOT_URL_MAX, type Bot, type BotTrigger } from '../../shared/bot';
import { taskTriggers } from '../../shared/triggers/list';
import { MIN_TASK_INTERVAL_MINUTES } from '../tasks/tasks_limits';
import { normalizeCron } from '../tasks/tasks_normalize_cron';
import { triggerFolder } from '../tasks/tasks_trigger_folder';
import { currentWorkspace } from '../workspaces/current';
import { workspaceBots } from './workspace';
import { phrase } from '../phrase';

// One trigger of the background task id as it is saved. owner: the bot that has the task already; folder: the bot's own.
export function checkTrigger(trigger: BotTrigger, id: string, owner?: Bot, folder?: string): BotTrigger {
	const stored = owner?.tasks?.find((task) => task.id === id);
	const before = stored ? taskTriggers(stored) : [];
	if (trigger.kind === 'start') return { kind: 'start' };
	if (trigger.kind === 'schedule') {
		const cron = typeof trigger.cron === 'string' ? normalizeCron(trigger.cron) : '';
		if (!cron) throw new Error(phrase('taskCron'));
		return before.find((item) => item.kind === 'schedule' && item.cron === cron) ?? { kind: 'schedule', cron, since: new Date().toISOString() };
	}
	if (trigger.kind === 'webhook') return { kind: 'webhook' };
	if (trigger.kind === 'page') {
		const url = typeof trigger.url === 'string' && trigger.url.length <= BOT_URL_MAX && URL.canParse(trigger.url) ? new URL(trigger.url) : undefined;
		if ((url?.protocol !== 'http:' && url?.protocol !== 'https:') || !Number.isInteger(trigger.minutes) || trigger.minutes < MIN_TASK_INTERVAL_MINUTES || trigger.minutes > 1440)
			throw new Error(phrase('taskPage'));
		return { kind: 'page', url: url.toString(), minutes: trigger.minutes };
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
			!wanted || before.some((item) => item.kind === 'event' && item.bot === wanted)
				? wanted
				: workspaceBots(currentWorkspace().id).find((item) => item.id === wanted || item.name.toLowerCase() === wanted.toLowerCase())?.id;
		if (wanted && !bot) throw new Error(phrase('taskBotMissing'));
		return { kind: 'event', ...(bot ? { bot } : {}), ...(outcome ? { outcome } : {}), ...(command ? { command } : {}) };
	}
	if (trigger.kind === 'task') {
		if (typeof trigger.task !== 'string' || !trigger.task || (trigger.on !== 'start' && trigger.on !== 'end')) throw new Error('Invalid background task trigger.');
		if (trigger.task === id) throw new Error(phrase('taskWaitsSelf'));
		return { kind: 'task', task: trigger.task, on: trigger.on };
	}
	if (trigger.kind === 'device') {
		if (!['wake', 'unlock', 'online', 'battery'].includes(trigger.on)) throw new Error('Invalid background task trigger.');
		return { kind: 'device', on: trigger.on };
	}
	if (trigger.kind !== 'files' || typeof trigger.folder !== 'string' || trigger.folder.length > BOT_FOLDER_MAX)
		throw new Error('Invalid background task trigger.');
	const watched = owner?.folder === folder && before.find((item) => item.kind === 'files' && item.folder === trigger.folder);
	if (watched) return watched;
	const root = folder ?? currentWorkspace().files;
	try {
		return { kind: 'files', folder: path.relative(fs.realpathSync(root), triggerFolder(root, trigger.folder)) };
	} catch (error) {
		throw new Error(error instanceof Error && !('code' in error) ? error.message : phrase('taskTriggerFolderMissing', { root }), { cause: error });
	}
}
