import { dialog, type MessageBoxOptions } from 'electron';
import type { BrowserTab, FrameWorld } from '../agent/tools/web/browser/pane';
import { phrase } from '../phrase';

// The page around a frame can mask it unseen by the frame, so an address or a login goes into one only after a question outside the page.
export async function confirmFrame(tab: BrowserTab, frame: FrameWorld, kind: 'login' | 'address'): Promise<boolean> {
	const site = new URL(frame.url).host;
	const options: MessageBoxOptions = {
		type: 'question',
		buttons: [phrase('cancel'), phrase('frameFill')],
		cancelId: 0,
		defaultId: 0,
		noLink: true,
		message: phrase(kind === 'login' ? 'loginFrame' : 'addressFrame', { site }),
		detail: phrase('frameHint', { site, page: new URL(tab.view.webContents.getURL()).host }),
	};
	const { response } = await (tab.host ? dialog.showMessageBox(tab.host, options) : dialog.showMessageBox(options));
	return response === 1;
}
