import { BrowserWindow, type BrowserWindowConstructorOptions, type WebContents } from 'electron';
import { isPrivacyEnabled } from '../../../../privacy/state';
import { webrtc } from '../../../../shield/webrtc';
import type { BrowserTab } from './pane';

// A pop-up the user opened on the same site or a sign-in provider, in the tab's own profile so the
// shield, the cookie rules and the network guard apply to it as to the tab. It keeps window.opener.
export function popup(tab: BrowserTab, options: BrowserWindowConstructorOptions): WebContents {
	const { webContents, width, height, x, y } = options as BrowserWindowConstructorOptions & { webContents?: WebContents };
	const window = new BrowserWindow({
		...{ webContents, width, height, x, y },
		parent: BrowserWindow.fromWebContents(tab.view.webContents) ?? undefined,
		autoHideMenuBar: true,
		webPreferences: {
			partition: tab.partition,
			sandbox: true,
			contextIsolation: true,
			nodeIntegration: false,
		},
	});
	const contents = window.webContents;
	contents.setWebRTCIPHandlingPolicy(webrtc(isPrivacyEnabled()));
	contents.setWindowOpenHandler(() => ({ action: 'deny' }));
	contents.on('will-navigate', (event, url) => {
		if (!/^https?:/i.test(url)) event.preventDefault();
	});
	tab.popup = window;
	window.once('closed', () => {
		if (tab.popup === window) tab.popup = undefined;
	});
	return contents;
}
