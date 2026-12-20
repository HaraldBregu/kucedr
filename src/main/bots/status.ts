import type { BotStatus } from '../../shared/bot';
import { stayAwake } from './awake';
import { botLoops } from './loops';
import { botStore } from './store';

// A bot's turn loop started in a session (status given) or ended (left out); the record shows the oldest loop still running and how many run.
export function markBot(id: string, session: string, status?: BotStatus): void {
	const loops = [...(botLoops.get(id) ?? []).filter((item) => item.session !== session), ...(status ? [status] : [])];
	botLoops.set(id, loops);
	stayAwake([...botLoops.values()].some((items) => items.length > 0));
	botStore().set(
		'bots',
		botStore()
			.get('bots')
			.map((bot) => {
				if (bot.id !== id) return bot;
				const { status: _old, ...rest } = bot;
				return loops[0] ? { ...rest, status: { ...loops[0], count: loops.length } } : rest;
			})
	);
}
