import type { BotStatus } from '../../shared/bot';
import { botLoops } from './loops';
import { botStore } from './store';

// A bot's turn loop started in a session (status given) or ended (left out); the record shows the oldest loop still running and how many run.
export function markBot(id: string, session: string, status?: BotStatus): void {
	const loops = [...(botLoops.get(id) ?? []).filter((item) => item.session !== session), ...(status ? [status] : [])];
	botLoops.set(id, loops);
	botStore().set(
		'bots',
		botStore()
			.get('bots')
			.map((bot) => {
				if (bot.id !== id) return bot;
				const { status: _old, ...rest } = bot;
				// What it works on is the user's own words, so the file is kept without them; listBots adds them.
				return loops[0] ? { ...rest, status: { ...loops[0], task: '', count: loops.length } } : rest;
			})
	);
}
