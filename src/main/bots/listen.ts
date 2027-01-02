import type { Bot, BotTask, BotTrigger } from '../../shared/bot';
import { taskTriggers } from '../../shared/triggers/list';
import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { excludedFolders } from '../workspaces/excluded';
import { resolveWorkspace } from '../workspaces/resolve';
import { held } from './hold';
import { listBots } from './list';
import { deviceListener } from './listeners/device';
import { eventListener } from './listeners/event';
import { filesListener } from './listeners/files';
import { pageListener } from './listeners/page';
import { scheduleListener } from './listeners/schedule';
import { startListener } from './listeners/start';
import { taskListener } from './listeners/task';
import { webhookListener } from './listeners/webhook';
import { whenOnline } from './online';

// Starts listening for one trigger of a bot's task and returns how to stop; fire starts the task, with what set it off as detail
// and, when another bot's run did, the bots whose runs led to it as chain.
// first is true only the first time the listeners are set up after the app starts; lost is called when the listener stopped by itself;
// led tells whether other bots are at work on something the bot led to, or were a moment ago.
type Listener = (
	bot: Bot,
	trigger: BotTrigger,
	fire: (detail?: string, chain?: readonly string[]) => boolean,
	first: boolean,
	task: BotTask,
	lost: () => void,
	led: () => boolean
) => (() => void) | undefined;

// Everything that can start a background task. A new kind is a member of BotTrigger, a file in listeners and a line here.
const listeners: Record<BotTrigger['kind'], Listener> = {
	schedule: scheduleListener,
	files: filesListener,
	start: startListener,
	webhook: webhookListener,
	page: pageListener,
	event: eventListener,
	task: taskListener,
	device: deviceListener,
};

// A listener that could not start, or stopped by itself, is tried again this long after.
const RETRY_MS = 60_000;

// The running listeners by what they listen for, so a change to one bot leaves the others' timers and watchers as they are.
const open = new Map<string, () => void>();
let runner: ((botId: string, taskId: string, kind: BotTrigger['kind'], detail?: string, chain?: readonly string[]) => boolean) | undefined;
let led: (botId: string) => boolean = () => false;
let listened = false;
let retry: NodeJS.Timeout | undefined;

// What a listener depends on: when any of it changes, the listener starts over.
function listenerKey(bot: Bot, task: BotTask, trigger: BotTrigger): string {
	const workspace = bot.workspace ?? DEFAULT_WORKSPACE;
	let files = '';
	if (trigger.kind === 'files')
		try {
			files = [bot.folder ?? resolveWorkspace(workspace).files, ...excludedFolders(workspace)].join('\n');
		} catch {
			// The listener says why when it starts.
		}
	const zone = trigger.kind === 'schedule' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '';
	return JSON.stringify([bot.id, task.id, workspace, trigger, trigger.kind === 'webhook' ? (task.hook ?? '') : '', files, zone]);
}

// Listens for every background task of every bot, in every workspace, but for the tasks the user paused and the bots switched off;
// called again whenever the bots change.
// Without run and leads it keeps those from the last call, for callers that cannot reach the agent.
export function listenBots(run = runner, leads = led): void {
	runner = run;
	led = leads;
	clearTimeout(retry);
	retry = undefined;
	if (!run) {
		for (const close of open.values()) close();
		open.clear();
		return;
	}
	const first = !listened;
	listened = true;
	const wanted = new Map<string, { bot: Bot; task: BotTask; trigger: BotTrigger }>();
	for (const bot of listBots().filter((item) => !item.disabled))
		for (const task of bot.tasks ?? []) if (!task.paused && !task.disabled) for (const trigger of taskTriggers(task)) wanted.set(listenerKey(bot, task, trigger), { bot, task, trigger });
	for (const [key, close] of open)
		if (!wanted.has(key)) {
			close();
			open.delete(key);
			held.delete(key);
		}
	const again = (): void => {
		retry ??= setTimeout(() => listenBots(), RETRY_MS);
		retry.unref();
	};
	for (const [key, { bot, task, trigger }] of wanted) {
		if (open.has(key)) continue;
		// A listener fires from a timer or a watcher, where nothing catches what the start throws.
		const start = (detail?: string, chain?: readonly string[]): boolean => {
			try {
				return runner?.(bot.id, task.id, trigger.kind, detail, chain) ?? false;
			} catch (error) {
				console.warn('[Bot]', `${bot.name}: the ${trigger.kind} listener could not start a run.`, error);
				return false;
			}
		};
		const fire = (detail?: string, chain?: readonly string[]): boolean => whenOnline(bot, task.id, key, () => start(detail, chain));
		const lost = (): void => {
			if (!open.delete(key)) return;
			again();
		};
		try {
			open.set(key, listeners[trigger.kind](bot, trigger, fire, first, task, lost, () => led(bot.id)) ?? (() => undefined));
		} catch (error) {
			console.warn('[Bot]', `${bot.name}: the ${trigger.kind} listener was not started.`, error);
			again();
		}
	}
}
