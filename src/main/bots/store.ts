import path from 'node:path';
import type Store from 'electron-store';
import type { Bot } from '../../shared/bot';
import { openStore } from '../shared/open_store';
import { userDataLocation } from '../shared/user_data_location';

let store: Store<{ bots: Bot[] }> | undefined;

// ponytail: every bot in one file; split per bot if bots grow large.
export function botStore(): Store<{ bots: Bot[] }> {
	return (store ??= openStore<{ bots: Bot[] }>({
		name: 'bots',
		cwd: path.resolve(userDataLocation(), 'settings'),
		defaults: { bots: [] },
	}));
}
