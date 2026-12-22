import { botStore } from './store';

// No bot is marked as working: the app quits, or starts after a crash. The marks hold the start of what the bots work on.
export function unmarkBots(): void {
	botStore().set('bots', botStore().get('bots').map(({ status: _status, ...bot }) => bot));
}
