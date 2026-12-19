import path from 'node:path';
import type Store from 'electron-store';
import type { Bot } from '../../shared/bot';
import { openStore } from '../shared/open_store';
import { userDataLocation } from '../shared/user_data_location';

let store: Store<{ bots: Bot[]; left: { bot: string; session: string }[] }> | undefined;

// ponytail: every bot in one file; split per bot if bots grow large.
export function botStore(): Store<{ bots: Bot[]; left: { bot: string; session: string }[] }> {
	if (store) return store;
	store = openStore<{ bots: Bot[]; left: { bot: string; session: string }[] }>({
		name: 'bots',
		cwd: path.resolve(userDataLocation(), 'settings'),
		defaults: { bots: [], left: [] },
	});
	// Bots saved before what they do was kept as description kept it as prompt; the prompt wins over a short description saved beside it.
	const bots = store.get('bots') as (Bot & { prompt?: string })[];
	if (bots.some((bot) => 'prompt' in bot))
		store.set(
			'bots',
			bots.map(({ prompt, ...bot }) => ({ ...bot, description: prompt ?? bot.description ?? '' }))
		);
	return store;
}
