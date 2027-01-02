import { once } from 'node:events';
import type { BrowserTab } from './pane';

const LEAVE_MS = 500;

export async function leaveFullScreen(tab: BrowserTab): Promise<void> {
	const contents = tab.view.webContents;
	const left = once(contents, 'leave-html-full-screen', { signal: AbortSignal.timeout(LEAVE_MS) });
	contents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
	await left.catch(() => undefined);
}
