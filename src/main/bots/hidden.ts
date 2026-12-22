import { app, BrowserWindow } from 'electron';
import { hide } from '../shared/hide';

const CHECK_MS = 5_000;

// Bots keep working with every window hidden, and the Dock icon on macOS, then the app quits as the user asked; a window shown
// again meanwhile keeps the app open. The app stays for all of them, those in the agents daemon too: it tells the user when one
// needs them and hands on what one has done.
// ponytail: checks every 5 s; a change event from markBot if the quit should follow the last run at once.
export function runHidden(busy: () => boolean, quit: () => void): void {
	if (!busy()) return quit();
	for (const win of BrowserWindow.getAllWindows()) hide(win);
	app.dock?.hide();
	const timer = setInterval(() => {
		// The pointer shown while a bot uses the computer is a window too, the only one that takes no focus.
		if (BrowserWindow.getAllWindows().some((win) => win.isVisible() && win.isFocusable())) {
			clearInterval(timer);
			void app.dock?.show();
			return;
		}
		if (busy()) return;
		clearInterval(timer);
		quit();
	}, CHECK_MS);
}
