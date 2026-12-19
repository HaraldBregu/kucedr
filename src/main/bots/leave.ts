import { botLoops } from './loops';
import { botStore } from './store';

// Before the app quits: the chats bots are still working in, to go on with at the next start.
export function leaveBots(): void {
	botStore().set('left', [...botLoops].flatMap(([bot, loops]) => loops.map(({ session }) => ({ bot, session }))));
}
