import type { BrowserWindow } from 'electron';
import { DEFAULT_WORKSPACE } from '../shared/workspaces_types';
import type { AppState } from './app_state';
import type { WindowFactory } from './window_factory';
import type { WindowContextManager } from './window_context';
import { attachWindowHandlers } from './window_events';
import { reloadAfterCrash } from './reload_after_crash';
import { bindWorkspace } from './workspaces/bind';
import { transientContents } from './workspaces/transient';
import { getPlatformTranslucencyOptions } from './translucency';
import { phrase } from './phrase';

const TRANSPARENT_WINDOW_BACKGROUND = '#00000000';

// The channels in a window of their own: every channel, the picked one's settings and its chats. Nothing runs in it, so closing it closes it.
export class ChannelsWindow {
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
		const win = this.windowFactory.create(
			{
				width: 1240,
				height: 760,
				center: true,
				minWidth: 900,
				minHeight: 480,
				frame: false,
				...(isMac && { titleBarStyle: 'hidden' as const, trafficLightPosition: { x: 16, y: 17 } }),
				transparent: !isMac,
				backgroundColor: TRANSPARENT_WINDOW_BACKGROUND,
				...getPlatformTranslucencyOptions(),
				title: phrase('channelsWindow'),
				show: false,
			},
			{ html: 'channels.html' }
		);
		this.window = win;
		this.windowContextManager.create(win);
		transientContents.add(win.webContents.id);
		bindWorkspace(win.webContents, DEFAULT_WORKSPACE);
		attachWindowHandlers(win);
		reloadAfterCrash(win, () => this.appState.isQuitting);
		win.on('closed', () => {
			if (this.window === win) this.window = null;
		});
		win.once('ready-to-show', () => {
			win.setBackgroundColor(TRANSPARENT_WINDOW_BACKGROUND);
			win.show();
		});
	}
}
