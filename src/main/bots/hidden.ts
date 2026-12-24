import { app, BrowserWindow } from 'electron';
import { hide } from '../shared/hide';
import { stayAwake } from './awake';

const CHECK_MS = 5_000;

// Bots and the assistant keep working with every window hidden, and the Dock icon on macOS, then the app quits as the user asked;
// a window shown again meanwhile keeps the app open. The app stays for all of them, those in the agents daemon too: it tells the
// user when one needs them and hands on what one has done, for which the quit waits until all was finished at two checks in a row.
// ponytail: checks every 5 s; a change event from markBot if the quit should follow the last run at once.
export function runHidden(unfinished: () => boolean, busy: () => boolean, quit: () => void): void {
	if (!unfinished()) return quit();
	for (const win of BrowserWindow.getAllWindows()) hide(win);
	app.dock?.hide();
	stayAwake('hidden', busy());
	let idle = 0;
	const timer = setInterval(() => {
		const shown = BrowserWindow.getAllWindows().some((win) => win.isVisible());
		stayAwake('hidden', !shown && busy());
		if (shown) {
			clearInterval(timer);
			void app.dock?.show();
			return;
		}
		idle = unfinished() ? 0 : idle + 1;
		if (idle < 2) return;
		clearInterval(timer);
		quit();
	}, CHECK_MS);
}
