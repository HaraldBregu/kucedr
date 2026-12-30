import { app, BrowserWindow } from 'electron';
import type { AppState } from './app_state';
import type { RendererContentOptions, WindowFactory } from './window_factory';
import type { WindowContextManager } from './window_context';
import { attachWindowHandlers } from './window_events';
import { detachTabs } from './agent/tools/web/browser/detach';
import { isLocked } from './lock/state';
import { bindWorkspace } from './workspaces/bind';
import { boundWorkspaces } from './workspaces/bound';
import { readWorkspaces } from './workspaces/read';
import { switchWorkspace } from './workspaces/switch';
import { getPlatformTranslucencyOptions } from './translucency';
import { attachRouteNavigation } from './attach_route_navigation';
import { reloadAfterCrash } from './reload_after_crash';
import { hide } from './shared/hide';
import { mainWindows } from './mains';
import { getLastWorkspace, getWindowBounds, getWindowMaximized, setLastWorkspace, setWindowBounds } from './settings_store';
import { DEFAULT_WORKSPACE } from '../shared/workspaces_types';
import { WindowChannels } from '../shared/ipc_channels_definitions';

const MINIMUM_WINDOW_WIDTH = 650;
const MINIMUM_WINDOW_HEIGHT = 600;
const TRANSPARENT_WINDOW_BACKGROUND = '#00000000';
const START_WINDOW_WIDTH = 880;
const START_WINDOW_HEIGHT = 680;

export class Main {
	private window: BrowserWindow | null = null;
	private start: BrowserWindow | null = null;
	private route: string | null = null;
	private readonly appWindows = new Set<BrowserWindow>();
	private onWindowVisibilityChange?: () => void;

	constructor(
		private appState: AppState,
		private windowFactory: WindowFactory,
		private windowContextManager: WindowContextManager
	) {
		// Constructor is now minimal
		// All services are managed by ServiceContainer in bootstrap
		// All IPC handlers are registered in IPC modules via bootstrap
	}

	private createWindowOptions(trafficLightPosition = { x: 16, y: 17 }) {
		const isMac = process.platform === 'darwin';
		return {
			...getWindowBounds(),
			minWidth: MINIMUM_WINDOW_WIDTH,
			minHeight: MINIMUM_WINDOW_HEIGHT,
			resizable: true,
			maximizable: true,
			fullscreenable: true,
			frame: false,
			// titleBarStyle:'hidden' on Windows retains native min/max/close buttons.
			// Only use it on macOS where it hides the title bar while keeping traffic lights.
			...(isMac && {
				titleBarStyle: 'hidden' as const,
				trafficLightPosition,
			}),
			transparent: !isMac,
			backgroundColor: TRANSPARENT_WINDOW_BACKGROUND,
			...getPlatformTranslucencyOptions(),
		};
	}

	private createStartWindowOptions() {
		return {
			...this.createWindowOptions(),
			width: START_WINDOW_WIDTH,
			height: START_WINDOW_HEIGHT,
			minWidth: START_WINDOW_WIDTH,
			minHeight: START_WINDOW_HEIGHT,
			resizable: false,
			maximizable: false,
			fullscreenable: false,
			center: true,
		};
	}

	private lastWorkspace(): string | undefined {
		const last = getLastWorkspace();
		return readWorkspaces().some((entry) => entry.id === last) ? last : undefined;
	}

	private trackWindowVisibility(win: BrowserWindow): void {
		win.on('show', () => {
			this.onWindowVisibilityChange?.();
		});

		win.on('hide', () => {
			this.onWindowVisibilityChange?.();
		});

		win.on('focus', () => {
			win.setMenuBarVisibility(true);
			win.autoHideMenuBar = false;
		});

		win.on('closed', () => {
			this.appWindows.delete(win);
			if (this.window?.id === win.id) {
				this.window = null;
			}
			this.onWindowVisibilityChange?.();
		});
	}

	private createLauncherWindow(
		options: {
			closeToTray?: boolean;
			workspaceId?: string;
			content?: RendererContentOptions;
			onReadyToShow?: (win: BrowserWindow) => void;
		} = {}
	): BrowserWindow {
		const { closeToTray = false, workspaceId, content, onReadyToShow } = options;
		const win = this.windowFactory.create(this.createWindowOptions(), content);
		win.setBackgroundColor(TRANSPARENT_WINDOW_BACKGROUND);
		this.appWindows.add(win);
		mainWindows.add(win);

		// Create window context for isolated services
		this.windowContextManager.create(win);
		if (workspaceId) bindWorkspace(win.webContents, workspaceId);
		const contentsId = win.webContents.id;
		win.on('focus', () => setLastWorkspace(boundWorkspaces.get(contentsId) ?? DEFAULT_WORKSPACE));
		win.on('close', () => {
			const { width, height } = win.getNormalBounds();
			setWindowBounds(width, height, win.isMaximized());
			if (!closeToTray && !this.appState.isQuitting) detachTabs(win);
		});

		attachWindowHandlers(win);
		this.trackWindowVisibility(win);
		attachRouteNavigation(win);
		reloadAfterCrash(win, () => this.appState.isQuitting);

		win.once('ready-to-show', () => {
			win.setBackgroundColor(TRANSPARENT_WINDOW_BACKGROUND);
			win.show();
			if (getWindowMaximized()) win.maximize();
			onReadyToShow?.(win);
		});

		if (closeToTray) {
			win.on('close', (event) => {
				if (this.appState.isQuitting) {
					return;
				}

				event.preventDefault();
				hide(win);
				this.onWindowVisibilityChange?.();
			});
			this.window = win;
		}

		return win;
	}

	getFocusedAppWindow(): BrowserWindow | null {
		const win = BrowserWindow.getFocusedWindow();
		return win && this.appWindows.has(win) ? win : null;
	}

	private getPreferredWindow(): BrowserWindow | null {
		if (this.window && !this.window.isDestroyed()) {
			return this.window;
		}

		return this.getOpenAppWindows()[0] ?? null;
	}

	private getOpenAppWindows(): BrowserWindow[] {
		const windows: BrowserWindow[] = [];
		for (const win of this.appWindows) {
			if (win.isDestroyed()) {
				this.appWindows.delete(win);
				continue;
			}
			windows.push(win);
		}
		return windows;
	}

	// The start window stays hidden until its renderer knows whether onboarding is needed.
	create(): BrowserWindow {
		if (this.start && !this.start.isDestroyed()) {
			if (this.start.isVisible()) this.start.focus();
			return this.start;
		}

		const win = this.windowFactory.create(this.createStartWindowOptions(), { hash: 'start' });
		mainWindows.add(win);
		win.setBackgroundColor(TRANSPARENT_WINDOW_BACKGROUND);
		this.windowContextManager.create(win);
		const workspaceId = this.lastWorkspace();
		if (workspaceId) bindWorkspace(win.webContents, workspaceId);
		attachWindowHandlers(win);
		reloadAfterCrash(win, () => this.appState.isQuitting);
		win.on('closed', () => {
			if (this.start === win) this.start = null;
		});
		this.start = win;
		if (isLocked()) win.once('ready-to-show', () => win.show());
		return win;
	}

	openStart(): void {
		if (this.start && !this.start.isDestroyed()) {
			if (process.platform === 'darwin') app.focus({ steal: true });
			this.start.show();
			this.start.focus();
			return;
		}

		this.create();
		this.getOpenAppWindows().forEach((win) => {
			detachTabs(win);
			win.destroy();
		});
	}

	openMain(): void {
		const start = this.start;
		this.start = null;
		const win = this.getPreferredWindow();
		if (win) {
			win.show();
			win.focus();
		} else {
			this.createLauncherWindow({
				closeToTray: true,
				workspaceId: this.lastWorkspace(),
				content: { hash: this.route ?? 'home' },
			});
		}
		this.route = null;
		start?.close();
	}

	showOrCreate(): void {
		const preferredWindow = this.getPreferredWindow();
		if (!preferredWindow) {
			this.create();
			return;
		}

		preferredWindow.show();
		preferredWindow.focus();
	}

	// workspaceId: opens the route in a window of that workspace, or else moves the main one there.
	showRoute(route: string, workspaceId?: string): void {
		const shows = (win: BrowserWindow): boolean =>
			workspaceId === undefined || (boundWorkspaces.get(win.webContents.id) ?? DEFAULT_WORKSPACE) === workspaceId;
		const preferred = this.getPreferredWindow();
		if (!preferred) {
			if (workspaceId !== undefined) setLastWorkspace(workspaceId);
			this.route = route;
			this.create();
			return;
		}

		const win = [preferred, ...this.getOpenAppWindows()].find(shows) ?? preferred;
		if (!shows(win) && workspaceId !== undefined) switchWorkspace(win.webContents, workspaceId);
		if (win.webContents.isLoading()) this.windowFactory.loadContent(win, { hash: route });
		else win.webContents.send(WindowChannels.openRoute, route);
		if (win.isMinimized()) win.restore();
		win.show();
		win.focus();
	}

	hide(): void {
		this.getOpenAppWindows().forEach((win) => {
			win.hide();
		});
	}

	toggleVisibility(): void {
		if (!this.isVisible()) {
			this.showOrCreate();
			return;
		}

		const windows = this.getOpenAppWindows();
		if (windows.length === 0) {
			this.create();
			return;
		}

		windows.forEach(hide);
	}

	isVisible(): boolean {
		return this.getOpenAppWindows().some((win) => win.isVisible());
	}

	setOnWindowVisibilityChange(callback: () => void): void {
		this.onWindowVisibilityChange = callback;
	}

	createAdditionalWindow(workspaceId?: string): BrowserWindow {
		if (this.start && !this.start.isDestroyed()) return this.create();
		return this.createLauncherWindow({ workspaceId });
	}

	getWindow(): BrowserWindow | null {
		return this.window;
	}
}
