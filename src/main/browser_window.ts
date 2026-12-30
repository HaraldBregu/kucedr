import { screen, type Rectangle } from 'electron';
import type { AppState } from './app_state';
import type { WindowFactory } from './window_factory';
import type { WindowContextManager } from './window_context';
import { paneEvents, paneTabs, paneWindows } from './agent/tools/web/browser/pane';
import { attachRouteNavigation } from './attach_route_navigation';
import { attachWindowHandlers } from './window_events';
import { reloadAfterCrash } from './reload_after_crash';
import { bindWorkspace } from './workspaces/bind';
import { transientContents } from './workspaces/transient';
import { getPlatformTranslucencyOptions } from './translucency';
import { phrase } from './phrase';

const TRANSPARENT_WINDOW_BACKGROUND = '#00000000';
const MINIMUM_WIDTH = 480;
const MINIMUM_HEIGHT = 400;

// The browser in a window of its own, one per workspace; closing it puts the browser back beside the chat.
export class DetachedBrowser {
	constructor(
		private readonly appState: AppState,
		private readonly windowFactory: WindowFactory,
		private readonly windowContextManager: WindowContextManager
	) {}

	private bounds(place?: Rectangle) {
		if (!place) return { width: 1100, height: 800, center: true };
		const width = Math.max(place.width, MINIMUM_WIDTH);
		const height = Math.max(place.height, MINIMUM_HEIGHT);
		const { workArea } = screen.getDisplayMatching(place);
		return {
			width,
			height,
			x: Math.max(workArea.x, Math.min(place.x, workArea.x + workArea.width - width)),
			y: Math.max(workArea.y, Math.min(place.y, workArea.y + workArea.height - height)),
		};
	}

	open(workspaceId: string, place?: Rectangle): void {
		const existing = paneWindows.get(workspaceId);
		if (existing && !existing.isDestroyed()) {
			if (existing.isMinimized()) existing.restore();
			existing.show();
			existing.focus();
			return;
		}
		const isMac = process.platform === 'darwin';
		const win = this.windowFactory.create(
			{
				...this.bounds(place),
				minWidth: MINIMUM_WIDTH,
				minHeight: MINIMUM_HEIGHT,
				frame: false,
				...(isMac && { titleBarStyle: 'hidden' as const, trafficLightPosition: { x: 16, y: 17 } }),
				transparent: !isMac,
				backgroundColor: TRANSPARENT_WINDOW_BACKGROUND,
				...getPlatformTranslucencyOptions(),
				title: phrase('browserWindow'),
				show: false,
			},
			{ html: 'browser.html' }
		);
		paneWindows.set(workspaceId, win);
		this.windowContextManager.create(win);
		transientContents.add(win.webContents.id);
		bindWorkspace(win.webContents, workspaceId);
		attachWindowHandlers(win);
		attachRouteNavigation(win);
		reloadAfterCrash(win, () => this.appState.isQuitting);
		// The pages are views of this window; they are taken off it first, so they live on for the chat's window.
		win.on('close', () => {
			for (const tab of paneTabs.values()) {
				if (tab.host !== win) continue;
				tab.view.setVisible(false);
				win.contentView.removeChildView(tab.view);
				tab.host = undefined;
			}
		});
		win.on('closed', () => {
			if (paneWindows.get(workspaceId) === win) paneWindows.delete(workspaceId);
			paneEvents.emit('change');
		});
		win.once('ready-to-show', () => {
			win.setBackgroundColor(TRANSPARENT_WINDOW_BACKGROUND);
			win.show();
		});
		paneEvents.emit('change');
	}
}
