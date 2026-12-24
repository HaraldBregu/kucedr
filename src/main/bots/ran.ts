import type { BotRun } from '../../shared/bot';
import { BOT_PAUSE_AFTER } from '../../shared/bot_paused';
import { botStore } from './store';

// Keeps what a bot's own run ended with, newest first: the latest 20, and past those the latest few of each task,
// which its 5-minute guard and its pause after failures read. One run of a task is kept once, as it ended last.
export function recordRun(id: string, run: BotRun): void {
	botStore().set(
		'bots',
		botStore()
			.get('bots')
			.map((bot) => {
				if (bot.id !== id) return bot;
				const runs = [run, ...(bot.runs ?? []).filter((item) => !run.task || item.task !== run.task || item.session !== run.session)];
				return { ...bot, runs: runs.filter((item, index) => index < 20 || (item.task && runs.slice(0, index).filter((other) => other.task === item.task).length < BOT_PAUSE_AFTER)) };
			})
	);
}
