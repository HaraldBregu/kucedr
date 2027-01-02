import { app } from 'electron';
import { quitHold } from './held';

// What the callbacks below started, which the app waits for before it ends.
export const quitWork: Promise<unknown>[] = [];

// Runs once, when the app quits for real and not on a quit that is held.
export function whenQuitting(run: () => unknown): void {
	const listener = (): void => {
		if (quitHold.held) return;
		app.off('before-quit', listener);
		quitWork.push(Promise.resolve(run()));
	};
	app.on('before-quit', listener);
}
