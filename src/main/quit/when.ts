import { app } from 'electron';
import { quitHold } from './held';

// Runs once, when the app quits for real and not on a quit that is held.
export function whenQuitting(run: () => void): void {
	const listener = (): void => {
		if (quitHold.held) return;
		app.off('before-quit', listener);
		run();
	};
	app.on('before-quit', listener);
}
