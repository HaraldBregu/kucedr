import { frameWorlds } from '../agent/tools/web/browser/frames';
import type { BrowserTab, FrameWorld } from '../agent/tools/web/browser/pane';
import { phrase } from '../phrase';

export async function still(
	tab: BrowserTab,
	frame: FrameWorld | undefined,
	fits: (url: string) => boolean
): Promise<void> {
	const live = !frame || (await frameWorlds(tab)).some((world) => world.key === frame.key);
	if (!live || !fits(frame?.url ?? tab.view.webContents.mainFrame.url))
		throw new Error(phrase('pageChanged'));
}
