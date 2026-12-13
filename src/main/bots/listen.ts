import type { Bot, BotRun } from '../../shared/bot';
import { listBots } from './list';
import { filesListener } from './listeners/files';
import { scheduleListener } from './listeners/schedule';
import { startListener } from './listeners/start';

type Kind = Exclude<BotRun['trigger'], 'manual'>;
// Starts listening for one bot and returns how to stop; fire starts the bot on its task, with what set it off as detail.
// first is true only the first time the listeners are set up after the app starts.
type Listener = (bot: Bot, fire: (detail?: string) => void, first: boolean) => (() => void) | undefined;

// Everything that can start a bot on its task. A new kind is a member of BotTrigger, a file in listeners and a line here.
const listeners: Record<Kind, Listener> = {
	schedule: scheduleListener,
	files: filesListener,
	start: startListener,
};

const closers: (() => void)[] = [];
let runner: ((botId: string, kind: Kind, detail?: string) => void) | undefined;
let listened = false;

// Listens for every bot that has a task, in every workspace; called again whenever the bots change.
// Without run it keeps the one from the last call, for callers that cannot reach the agent.
// ponytail: a time that passes while the app is closed is skipped; add catch-up as Tasks has when it is missed.
export function listenBots(run = runner): void {
	runner = run;
	for (const close of closers.splice(0)) close();
	if (!run) return;
	const first = !listened;
	listened = true;
	for (const bot of listBots()) {
		if (!bot.goal) continue;
		const kinds: Kind[] = ['schedule', ...(bot.trigger ? [bot.trigger.kind] : [])];
		for (const kind of kinds) {
			// A listener fires from a timer or a watcher, where nothing catches what the start throws.
			const fire = (detail?: string): void => {
				try {
					run(bot.id, kind, detail);
				} catch (error) {
					console.warn('[Bot]', `${bot.name}: the ${kind} listener could not start a run.`, error);
				}
			};
			try {
				const close = listeners[kind](bot, fire, first);
				if (close) closers.push(close);
			} catch (error) {
				console.warn('[Bot]', `${bot.name}: the ${kind} listener was not started.`, error);
			}
		}
	}
}
