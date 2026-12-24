import { driven } from '../agent/tools/web/browser/driven';
import { focus } from '../agent/tools/web/browser/focus';
import { paneShown, paneTabs } from '../agent/tools/web/browser/pane';

const REST_MS = 60_000;

// A page that acts as if it were on screen draws all the time, so one nobody has seen or used
// for a while becomes an ordinary background tab until `wake`.
export function restTabs(): void {
	const seen = new Set(
		[...paneShown.values()].filter(
			(tab) =>
				tab.host && !tab.host.isDestroyed() && tab.host.isVisible() && !tab.host.isMinimized()
		)
	);
	for (const tab of paneTabs.values()) {
		if (seen.has(tab) || driven(tab)) tab.used = Date.now();
		const resting = Date.now() - tab.used >= REST_MS;
		if (resting === tab.resting || tab.view.webContents.isDestroyed()) continue;
		tab.resting = resting;
		focus(tab);
	}
}
