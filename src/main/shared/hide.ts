import type { BrowserWindow } from 'electron';

// Hides a window. A full-screen one leaves full screen first, since macOS shows a black screen in its place otherwise.
export function hide(win: BrowserWindow): void {
	if (process.platform !== 'darwin' || !win.isFullScreen()) {
		win.hide();
		return;
	}
	win.once('leave-full-screen', () => win.hide());
	win.setFullScreen(false);
}
