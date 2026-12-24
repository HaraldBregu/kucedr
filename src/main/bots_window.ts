import { DEFAULT_WORKSPACE } from '../shared/workspaces_types';
import { bindWorkspace } from './workspaces/bind';
import { transientContents } from './workspaces/transient';
import { app, screen, type BrowserWindow, type Rectangle } from 'electron';
import type { AppState } from './app_state';
import type { WindowFactory } from './window_factory';
import type { WindowContextManager } from './window_context';
import { attachWindowHandlers } from './window_events';
import { reloadAfterCrash } from './reload_after_crash';
import { hide } from './shared/hide';
import { getPlatformTranslucencyOptions } from './translucency';
import { phrase } from './phrase';

const TRANSPARENT_WINDOW_BACKGROUND = '#00000000';
const LEFT_MS = 60_000;

export class BotsWindow {
	private window: BrowserWindow | null = null;
	// Where it was when it was last hidden, and the timer that runs until it is shown again.
	private place?: Rectangle;
	private maximized = false;
	private left?: NodeJS.Timeout;

	constructor(
		private readonly appState: AppState,
		private readonly windowFactory: WindowFactory,
		private readonly windowContextManager: WindowContextManager,
		private readonly busy: (win: BrowserWindow) => boolean
	) {}

	private bounds() {
		if (!this.place) return { width: 1240, height: 720, center: true };
		const { x, y, width, height } = this.place;
		// The display it was on can be gone.
		const { workArea } = screen.getDisplayMatching(this.place);
		return {
			width,
			height,
			x: Math.max(workArea.x, Math.min(x, workArea.x + workArea.width - width)),
			y: Math.max(workArea.y, Math.min(y, workArea.y + workArea.height - height)),
		};
	}

	private createWindowOptions() {
		const isMac = process.platform === 'darwin';
		return {
			...this.bounds(),
			minWidth: 680,
			minHeight: 440,
			frame: false,
			...(isMac && {
				titleBarStyle: 'hidden' as const,
				trafficLightPosition: { x: 16, y: 17 },
			}),
			transparent: !isMac,
			backgroundColor: TRANSPARENT_WINDOW_BACKGROUND,
			...getPlatformTranslucencyOptions(),
			title: phrase('botsWindow'),
			show: false,
		};
	}

	show(): void {
		const existing = this.window;
		if (existing && !existing.isDestroyed()) {
			if (process.platform === 'darwin') app.focus({ steal: true });
			existing.restore();
			existing.show();
			existing.focus();
			return;
		}
		const win = this.windowFactory.create(this.createWindowOptions(), { html: 'bots.html' });
		this.window = win;
		win.setBackgroundColor(TRANSPARENT_WINDOW_BACKGROUND);
		this.windowContextManager.create(win);
		transientContents.add(win.webContents.id);
		bindWorkspace(win.webContents, DEFAULT_WORKSPACE);
		attachWindowHandlers(win);
		reloadAfterCrash(win, () => this.appState.isQuitting);
		win.on('close', (event) => {
			if (this.appState.isQuitting || this.left) return;
			event.preventDefault();
			this.hide();
		});
		// A form half filled in keeps the window, though it must not keep the app from quitting.
		win.webContents.on('will-prevent-unload', (event) => {
			if (this.appState.isQuitting) event.preventDefault();
		});
		win.on('show', () => this.stay());
		win.on('closed', () => {
			this.stay();
			if (this.window?.id === win.id) this.window = null;
		});
		win.once('ready-to-show', () => {
			win.setBackgroundColor(TRANSPARENT_WINDOW_BACKGROUND);
			this.show();
			if (this.maximized) win.maximize();
		});
	}

	// Closing a window cancels its running chats, so this one is only hidden, and closed once it was left for a minute with nothing going on.
	// Two looks in a row must find nothing, as it sends a message that waited for a run a moment after that run ended.
	hide(): void {
		const win = this.window;
		if (!win || win.isDestroyed()) return;
		this.place = win.getNormalBounds();
		this.maximized = win.isMaximized();
		hide(win);
		this.stay();
		let quiet = false;
		this.left = setInterval(() => {
			const busy = this.busy(win);
			if (quiet && !busy) win.close();
			quiet = !busy;
		}, LEFT_MS / 2);
	}

	private stay(): void {
		clearInterval(this.left);
		this.left = undefined;
	}

	toggle(): void {
		const win = this.window;
		if (win && !win.isDestroyed() && win.isVisible() && win.isFocused()) win.hide();
		else this.show();
	}
}
