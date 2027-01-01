import { screen, type BrowserWindow } from 'electron';
import { DEFAULT_WORKSPACE } from '../shared/workspaces_types';
import type { AppState } from './app_state';
import type { WindowFactory } from './window_factory';
import type { WindowContextManager } from './window_context';
import { attachWindowHandlers } from './window_events';
import { reloadAfterCrash } from './reload_after_crash';
import { getLastWorkspace } from './settings_store';
import { bindWorkspace } from './workspaces/bind';
import { readWorkspaces } from './workspaces/read';
import { transientContents } from './workspaces/transient';
import { phrase } from './phrase';

const WIDTH = 900;
const HEIGHT = 560;

// The terminals of the workspace used last in a window with the system's own title bar, which stays above the others and is on
// every desktop, full screen ones among them, so it is there wherever the user goes. Its shells run on once it is closed.
// Windows has no way to show a window on all its desktops: there it only stays above the others.
export class TerminalWindow {
	private window: BrowserWindow | null = null;

	constructor(
		private readonly appState: AppState,
		private readonly windowFactory: WindowFactory,
		private readonly windowContextManager: WindowContextManager
	) {}

	show(): void {
		const existing = this.window;
		if (existing && !existing.isDestroyed()) {
			if (existing.isMinimized()) existing.restore();
			existing.show();
			existing.focus();
			return;
		}
		const isMac = process.platform === 'darwin';
		const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
		const win = this.windowFactory.create(
			{
				width: WIDTH,
				height: HEIGHT,
				x: Math.round(workArea.x + (workArea.width - WIDTH) / 2),
				y: Math.round(workArea.y + (workArea.height - HEIGHT) / 2),
				minWidth: 480,
				minHeight: 240,
				// macOS shows only a panel above another app's full screen window.
				...(isMac && { type: 'panel' }),
				fullscreenable: false,
				alwaysOnTop: true,
				title: phrase('terminalWindow'),
				show: false,
			},
			{ html: 'terminal.html' }
		);
		this.window = win;
		win.setMenuBarVisibility(false);
		// Without the skip macOS takes the app out of the Dock.
		win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
		this.windowContextManager.create(win);
		transientContents.add(win.webContents.id);
		const last = getLastWorkspace();
		bindWorkspace(win.webContents, readWorkspaces().some(({ id }) => id === last) ? last : DEFAULT_WORKSPACE);
		attachWindowHandlers(win);
		reloadAfterCrash(win, () => this.appState.isQuitting);
		win.on('closed', () => {
			if (this.window === win) this.window = null;
		});
		win.once('ready-to-show', () => win.show());
	}
}
