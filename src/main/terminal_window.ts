import { screen, type BrowserWindow, type Rectangle } from 'electron';
import { DEFAULT_WORKSPACE } from '../shared/workspaces_types';
import type { AppState } from './app_state';
import type { WindowFactory } from './window_factory';
import type { WindowContextManager } from './window_context';
import { attachWindowHandlers } from './window_events';
import { reloadAfterCrash } from './reload_after_crash';
import { getTerminalFollows, getTerminalWorkspace, setTerminalWorkspace } from './settings_store';
import { getPlatformTranslucencyOptions } from './translucency';
import { bindWorkspace } from './workspaces/bind';
import { boundWorkspaces } from './workspaces/bound';
import { readWorkspaces } from './workspaces/read';
import { transientContents } from './workspaces/transient';
import { phrase } from './phrase';

const TRANSPARENT_WINDOW_BACKGROUND = '#00000000';
const WIDTH = 900;
const HEIGHT = 560;

// The terminals in a window of their own, of a workspace picked in it, apart from the main window's. Its shells run on once it is
// closed. When the user has it follow, it stays above the others and is on every desktop, full screen ones among them.
// Windows has no way to show a window on all its desktops: there it then only stays above the others.
export class TerminalWindow {
	private window: BrowserWindow | null = null;

	constructor(
		private readonly appState: AppState,
		private readonly windowFactory: WindowFactory,
		private readonly windowContextManager: WindowContextManager
	) {}

	show(): void {
		const existing = this.window;
		if (!existing || existing.isDestroyed()) return this.open();
		if (existing.isMinimized()) existing.restore();
		existing.show();
		existing.focus();
	}

	// Makes the open window anew in its place, as macOS cannot turn one into a panel or back.
	renew(): void {
		const win = this.window;
		if (!win || win.isDestroyed()) return;
		const bounds = win.getNormalBounds();
		this.keep(win);
		win.destroy();
		this.open(bounds);
	}

	private keep(win: BrowserWindow): void {
		setTerminalWorkspace(boundWorkspaces.get(win.webContents.id) ?? DEFAULT_WORKSPACE);
	}

	private open(bounds?: Rectangle): void {
		const isMac = process.platform === 'darwin';
		const follows = getTerminalFollows();
		const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
		const win = this.windowFactory.create(
			{
				...(bounds ?? {
					width: WIDTH,
					height: HEIGHT,
					x: Math.round(workArea.x + (workArea.width - WIDTH) / 2),
					y: Math.round(workArea.y + (workArea.height - HEIGHT) / 2),
				}),
				minWidth: 560,
				minHeight: 240,
				frame: false,
				...(isMac && { titleBarStyle: 'hidden' as const, trafficLightPosition: { x: 16, y: 17 } }),
				transparent: !isMac,
				backgroundColor: TRANSPARENT_WINDOW_BACKGROUND,
				...getPlatformTranslucencyOptions(),
				// macOS shows only a panel above another app's full screen window.
				...(follows && isMac && { type: 'panel' }),
				fullscreenable: !follows,
				alwaysOnTop: follows,
				title: phrase('terminalWindow'),
				show: false,
			},
			{ html: 'terminal.html' }
		);
		this.window = win;
		// Without the skip macOS takes the app out of the Dock.
		if (follows) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
		this.windowContextManager.create(win);
		transientContents.add(win.webContents.id);
		const last = getTerminalWorkspace();
		bindWorkspace(win.webContents, readWorkspaces().some(({ id }) => id === last) ? last : DEFAULT_WORKSPACE);
		attachWindowHandlers(win);
		reloadAfterCrash(win, () => this.appState.isQuitting);
		win.on('close', () => this.keep(win));
		win.on('closed', () => {
			if (this.window === win) this.window = null;
		});
		win.once('ready-to-show', () => {
			win.setBackgroundColor(TRANSPARENT_WINDOW_BACKGROUND);
			win.show();
		});
	}
}
