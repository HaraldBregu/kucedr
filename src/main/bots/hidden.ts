import { app, BrowserWindow } from 'electron';
import { botLoops } from './loops';

const CHECK_MS = 5_000;

// Bots keep working with every window hidden, and the Dock icon on macOS, then the app quits as the user asked; a window shown
// again meanwhile keeps the app open.
// ponytail: checks every 5 s; a change event from markBot if the quit should follow the last run at once.
export function runHidden(quit: () => void): void {
	for (const win of BrowserWindow.getAllWindows()) win.hide();
	app.dock?.hide();
	const timer = setInterval(() => {
		if (BrowserWindow.getAllWindows().some((win) => win.isVisible())) {
			clearInterval(timer);
			void app.dock?.show();
			return;
		}
		if ([...botLoops.values()].some((loops) => loops.length > 0)) return;
		clearInterval(timer);
		quit();
	}, CHECK_MS);
}
