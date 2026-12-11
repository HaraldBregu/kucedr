import type { BotRun } from '../../shared/bot';
import { botStore } from './store';

// Keeps what a bot's own run ended with, newest first.
export function recordRun(id: string, run: BotRun): void {
	botStore().set(
		'bots',
		botStore()
			.get('bots')
			.map((bot) => (bot.id === id ? { ...bot, runs: [run, ...(bot.runs ?? [])].slice(0, 20) } : bot))
	);
}
