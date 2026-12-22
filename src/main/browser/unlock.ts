import type { BrowserTab, FrameWorld } from '../agent/tools/web/browser/pane';
import { BrowserChannels } from '../../shared/ipc_channels_definitions';
import { fillLogin } from './fill';
import { LOCKED } from './passwords';

export const isLocked = (error: unknown): boolean => error instanceof Error && error.message === LOCKED;

// Fills a picked login; while the saved passwords are locked, keeps the pick and asks the window
// showing the tab for the primary password, then fills it once they are opened.
export async function fillOrUnlock(tab: BrowserTab, id: string, frame?: FrameWorld): Promise<void> {
	tab.pendingFill = undefined;
	try {
		await fillLogin(tab, id, frame);
	} catch (error) {
		if (!isLocked(error)) throw error;
		tab.pendingFill = { id, frame };
		tab.host?.webContents.send(BrowserChannels.passwordsLocked, tab.id);
	}
}
