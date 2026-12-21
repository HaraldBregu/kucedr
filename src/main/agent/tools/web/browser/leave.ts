import type { BrowserTab } from './pane';

export async function leaveFullScreen(tab: BrowserTab): Promise<void> {
	await tab.view.webContents.mainFrame.executeJavaScript('document.exitFullscreen()').catch(() => undefined);
}
