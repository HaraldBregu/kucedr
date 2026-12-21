import { DEFAULT_WORKSPACE } from '../../shared/workspaces_types';
import { botStore } from './store';

// At start: each chat a bot was working in when the app quit goes on, once; a bot deleted since is left out.
export function resumeBots(wake: (session: string, workspace: string) => void): void {
	const left = botStore().get('left');
	if (left.length === 0) return;
	botStore().set('left', []);
	const bots = botStore().get('bots');
	for (const { bot, session } of left) {
		const found = bots.find((item) => item.id === bot);
		if (found) wake(session, found.workspace ?? DEFAULT_WORKSPACE);
	}
}
