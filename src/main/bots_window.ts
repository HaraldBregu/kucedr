import { DEFAULT_WORKSPACE } from '../shared/workspaces_types';
import { bindWorkspace } from './workspaces/bind';
import { transientContents } from './workspaces/transient';
import { app, type BrowserWindow } from 'electron';
import type { AppState } from './app_state';
import type { WindowFactory } from './window_factory';
import type { WindowContextManager } from './window_context';
import { attachWindowHandlers } from './window_events';
import { reloadAfterCrash } from './reload_after_crash';
import { hide } from './shared/hide';
import { getPlatformTranslucencyOptions } from './translucency';
import { phrase } from './phrase';

const TRANSPARENT_WINDOW_BACKGROUND = '#00000000';

export class BotsWindow {
	private window: BrowserWindow | null = null;

	constructor(
		private readonly appState: AppState,
		private readonly windowFactory: WindowFactory,
		private readonly windowContextManager: WindowContextManager
	) {}

	private createWindowOptions() {
		const isMac = process.platform === 'darwin';
		return {
			width: 1240,
			height: 720,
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
			center: true,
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
		// Closing a window cancels its running chats, so this one hides until the app quits.
		win.on('close', (event) => {
			if (this.appState.isQuitting) return;
			event.preventDefault();
			hide(win);
		});
		win.on('closed', () => {
			if (this.window?.id === win.id) this.window = null;
		});
		win.once('ready-to-show', () => {
			win.setBackgroundColor(TRANSPARENT_WINDOW_BACKGROUND);
			this.show();
		});
	}

	hide(): void {
		const win = this.window;
		if (!win || win.isDestroyed()) return;
		hide(win);
	}

	toggle(): void {
		const win = this.window;
		if (win && !win.isDestroyed() && win.isVisible() && win.isFocused()) win.hide();
		else this.show();
	}
}
