import type { BrowserWindow } from 'electron';

// Puts a window above the others and on every desktop, or back among them. Above another app's full screen window macOS shows it
// only when it was created as a panel.
export function follow(win: BrowserWindow, follows: boolean): void {
	win.setFullScreenable(!follows);
	win.setAlwaysOnTop(follows);
	// Without the skip macOS takes the app out of the Dock.
	win.setVisibleOnAllWorkspaces(follows, { visibleOnFullScreen: follows, skipTransformProcessType: true });
}
