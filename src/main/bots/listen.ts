import type { Bot, BotTrigger } from '../../shared/bot';
import { listBots } from './list';
import { filesListener } from './listeners/files';
import { scheduleListener } from './listeners/schedule';
import { startListener } from './listeners/start';

// Starts listening for one trigger of a bot's task and returns how to stop; fire starts the task, with what set it off as detail.
// first is true only the first time the listeners are set up after the app starts.
type Listener = (bot: Bot, trigger: BotTrigger, fire: (detail?: string) => void, first: boolean) => (() => void) | undefined;

// Everything that can start a background task. A new kind is a member of BotTrigger, a file in listeners and a line here.
const listeners: Record<BotTrigger['kind'], Listener> = {
	schedule: scheduleListener,
	files: filesListener,
	start: startListener,
};

const closers: (() => void)[] = [];
let runner: ((botId: string, taskId: string, kind: BotTrigger['kind'], detail?: string) => void) | undefined;
let listened = false;

// Listens for every background task of every bot, in every workspace; called again whenever the bots change.
// Without run it keeps the one from the last call, for callers that cannot reach the agent.
// ponytail: a time that passes while the app is closed is skipped; add catch-up as Tasks has when it is missed.
export function listenBots(run = runner): void {
	runner = run;
	for (const close of closers.splice(0)) close();
	if (!run) return;
	const first = !listened;
	listened = true;
	for (const bot of listBots())
		for (const { id, trigger } of bot.tasks ?? []) {
			if (!trigger) continue;
			// A listener fires from a timer or a watcher, where nothing catches what the start throws.
			const fire = (detail?: string): void => {
				try {
					run(bot.id, id, trigger.kind, detail);
				} catch (error) {
					console.warn('[Bot]', `${bot.name}: the ${trigger.kind} listener could not start a run.`, error);
				}
			};
			try {
				const close = listeners[trigger.kind](bot, trigger, fire, first);
				if (close) closers.push(close);
			} catch (error) {
				console.warn('[Bot]', `${bot.name}: the ${trigger.kind} listener was not started.`, error);
			}
		}
}
