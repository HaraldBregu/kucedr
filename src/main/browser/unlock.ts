import { paneShown, type BrowserTab, type FrameWorld } from '../agent/tools/web/browser/pane';
import { BrowserChannels } from '../../shared/ipc_channels_definitions';
import { fillLogin } from './fill';
import { phrase } from '../phrase';

export const isLocked = (error: unknown): boolean => error instanceof Error && error.message === phrase('passwordsLocked');

// Fills a picked login; while the saved passwords are locked, keeps the pick and asks the window
// showing the tab for the primary password, or the next one to show it when its browser is
// closed, then fills it once they are opened.
export async function fillOrUnlock(tab: BrowserTab, id: string, frame?: FrameWorld): Promise<void> {
	tab.pendingFill = undefined;
	try {
		await fillLogin(tab, id, frame);
	} catch (error) {
		if (!isLocked(error)) throw error;
		const window = tab.host && !tab.host.isDestroyed() ? tab.host.webContents : undefined;
		const asked = window !== undefined && paneShown.has(window);
		tab.pendingFill = { id, frame, asked };
		if (asked) window.send(BrowserChannels.passwordsLocked, tab.id);
	}
}
