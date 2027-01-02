import {
	ipcMain,
	BrowserWindow,
	dialog,
	Menu as ElectronMenu,
	type MenuItemConstructorOptions,
} from 'electron';
import type { IpcModule } from './core/module';
import type { EventBus } from '../event_bus';
import { wrapIpcHandler } from './core/error_handler';
import { WindowChannels } from '../../shared/ipc_channels_definitions';
import type { LoggerService } from '../shared';
import type { ContextMenuDescriptor, ContextMenuRole } from '../../shared/window_types';
import { paneWindows } from '../agent/tools/web/browser/pane';
import type { AppRegistry } from '../apps/app_registry';
import { openAppWindows } from '../apps/app_render';
import { isAppNavigationBarOptions } from '../../shared/navigationbar_validate';
import { setAppNavigationBar } from '../apps/app_navigationbar_set';
import { dispatchAppNavigationBarButton } from '../apps/app_navigationbar_click';
import { getWindowSize, setWindowSize } from '../settings_store';
import { WINDOW_SIZES, type WindowSize } from '../../shared/window_size';
import { senderWorkspace } from '../workspaces/sender';
import { phrase } from '../phrase';

const contextMenuRoles = new Set<ContextMenuRole>([
	'undo',
	'redo',
	'cut',
	'copy',
	'paste',
	'pasteAndMatchStyle',
	'delete',
	'selectAll',
]);
// Counted across submenus; enough for a bookmarks menu with its folders.
const maxContextMenuItems = 1000;
const maxContextMenuTextLength = 120;

export interface WindowIpcDeps {
	logger: LoggerService;
	appRegistry: AppRegistry;
	openMain?: () => void;
	showRoute?: (route: string, workspaceId?: string) => void;
	openStart?: () => void;
	openBots?: () => void;
	openChannels?: () => void;
}

/**
 * IPC handlers for window management operations.
 *
 * Channels (send/on):
 *  - window:minimize   (send) -- Minimize the window
 *  - window:maximize   (send) -- Toggle maximize state
 *  - window:close      (send) -- Close the window
 *  - window:popup-menu (send) -- Show application menu as popup (Windows/Linux)
 *
 * Channels (invoke/handle):
 *  - window:is-maximized  (query) -- Check if window is maximized
 *  - window:is-fullscreen (query) -- Check if window is in fullscreen
 *  - window:context-menu:show (command) -- Show a native context menu
 * Event channels (push):
 *  - window:maximize-change  -- Window maximize state changed
 *  - window:fullscreen-change -- Window fullscreen state changed
 */
export class WindowIpc implements IpcModule<WindowIpcDeps> {
	readonly name = 'window';

	register(
		{ logger, appRegistry, openMain, showRoute, openStart, openBots, openChannels }: WindowIpcDeps,
		_eventBus: EventBus
	): void {
		const trusted = (event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean =>
			event.senderFrame === event.sender.mainFrame && !appRegistry.has(event.sender);

		// --- Send handlers (fire-and-forget) ---

		ipcMain.on(WindowChannels.minimize, (event) => {
			const win = BrowserWindow.fromWebContents(event.sender);
			if (win) win.minimize();
		});

		ipcMain.on(WindowChannels.maximize, (event) => {
			const win = BrowserWindow.fromWebContents(event.sender);
			if (win) {
				if (win.isFullScreen()) {
					win.setFullScreen(false);
					return;
				}
				if (!win.isMaximizable()) return;
				if (win.isMaximized()) {
					win.unmaximize();
				} else {
					win.maximize();
				}
			}
		});

		ipcMain.on(WindowChannels.close, (event) => {
			const win = BrowserWindow.fromWebContents(event.sender);
			if (win) win.close();
		});

		ipcMain.on(WindowChannels.openMain, (event) => {
			if (trusted(event)) openMain?.();
		});

		ipcMain.on(WindowChannels.showRoute, (event, route: unknown) => {
			if (!trusted(event) || typeof route !== 'string' || !/^[\w/-]{1,200}$/.test(route)) return;
			// The browser's own window asks for a page of its workspace, which the main window may have left.
			const browser = [...paneWindows.values()].some((win) => win.webContents === event.sender);
			showRoute?.(route, browser ? senderWorkspace(event.sender)?.id : undefined);
		});

		ipcMain.on(WindowChannels.openStart, (event) => {
			if (trusted(event)) openStart?.();
		});

		ipcMain.on(WindowChannels.openBots, (event) => {
			if (trusted(event)) openBots?.();
		});

		ipcMain.on(WindowChannels.openChannels, (event) => {
			if (trusted(event)) openChannels?.();
		});

		ipcMain.on(WindowChannels.popupMenu, (event) => {
			const win = BrowserWindow.fromWebContents(event.sender);
			if (win) {
				const menu = ElectronMenu.getApplicationMenu();
				if (menu) {
					menu.popup({ window: win });
				}
			}
		});

		ipcMain.on(WindowChannels.navigationBarSidebarWidthSet, (event, width) => {
			if (
				width !== null &&
				(typeof width !== 'number' || !Number.isFinite(width) || width < 0 || width > 800)
			) {
				return;
			}
			let appId: string;
			try {
				appId = appRegistry.resolve(event.sender);
			} catch {
				return;
			}
			const appWindow = openAppWindows.get(appId)?.window;
			if (!appWindow || appWindow.isDestroyed()) return;
			appWindow.webContents.send(WindowChannels.navigationBarSidebarWidthChanged, width);
		});

		ipcMain.on(WindowChannels.navigationBarOptionsSet, (event, options) => {
			if (!isAppNavigationBarOptions(options)) return;
			let appId: string;
			try {
				appId = appRegistry.resolve(event.sender);
			} catch {
				return;
			}
			setAppNavigationBar(appId, options);
		});

		ipcMain.on(WindowChannels.navigationBarButtonClick, (event, buttonId) => {
			if (typeof buttonId !== 'string' || !buttonId.trim() || buttonId.length > 120) return;
			dispatchAppNavigationBarButton(event.sender, buttonId);
		});

		// --- Query handlers (invoke/handle) ---
		ipcMain.handle(
			WindowChannels.isMaximized,
			wrapIpcHandler((event) => {
				const win = BrowserWindow.fromWebContents(event.sender);
				return win ? win.isMaximized() : false;
			}, 'window:is-maximized')
		);

		ipcMain.handle(
			WindowChannels.isFullScreen,
			wrapIpcHandler((event) => {
				const win = BrowserWindow.fromWebContents(event.sender);
				return win ? win.isFullScreen() : false;
			}, 'window:is-fullscreen')
		);

		ipcMain.handle(
			WindowChannels.getSize,
			wrapIpcHandler(() => getWindowSize(), 'window:get-size')
		);

		ipcMain.handle(
			WindowChannels.setSize,
			wrapIpcHandler((event, size: WindowSize) => {
				if (!trusted(event)) throw new Error('Privileged IPC is unavailable to this renderer.');
				if (!Object.hasOwn(WINDOW_SIZES, size)) throw new Error('Invalid window size.');
				const win = BrowserWindow.fromWebContents(event.sender);
				if (!win) throw new Error('Window unavailable.');
				if (win.isMaximized()) win.unmaximize();
				const { width, height } = WINDOW_SIZES[size];
				win.setSize(width, height, true);
				setWindowSize(size);
				const menuItem = ElectronMenu.getApplicationMenu()?.getMenuItemById(`window-size-${size}`);
				if (menuItem) menuItem.checked = true;
			}, 'window:set-size')
		);

		ipcMain.handle(
			WindowChannels.showContextMenu,
			wrapIpcHandler((event, items: ContextMenuDescriptor[]) => {
				if (!trusted(event)) throw new Error('Privileged IPC is unavailable to this renderer.');
				const win = BrowserWindow.fromWebContents(event.sender);
				if (!win) return null;
				const count = (list: ContextMenuDescriptor[]): number =>
					list.reduce(
						(total, item) => total + 1 + (item?.type === 'submenu' && Array.isArray(item.items) ? count(item.items) : 0),
						0
					);
				if (!Array.isArray(items) || items.length === 0) {
					throw new Error('Context menu requires at least one item.');
				}
				if (count(items) > maxContextMenuItems) {
					throw new Error(`Context menu supports at most ${maxContextMenuItems} items.`);
				}

				return new Promise<string | null>((resolve) => {
					let selectedId: string | null = null;
					const build = (list: ContextMenuDescriptor[]): MenuItemConstructorOptions[] => list.map((item) => {
						if (typeof item !== 'object' || item === null) {
							throw new Error('Context menu items must be objects.');
						}
						if (item.type === 'separator') return { type: 'separator' };
						if (item.type === 'submenu') {
							if (
								typeof item.label !== 'string' ||
								!item.label.trim() ||
								item.label.length > maxContextMenuTextLength ||
								!Array.isArray(item.items) ||
								item.items.length === 0
							) {
								throw new Error('Context submenus require a label and items.');
							}
							return { label: item.label.replaceAll('&', '&&'), submenu: build(item.items) };
						}
						if (item.type === 'role') {
							if (!contextMenuRoles.has(item.role)) {
								throw new Error(`Unsupported context menu role: ${item.role}`);
							}
							if (
								item.label !== undefined &&
								(typeof item.label !== 'string' ||
									!item.label.trim() ||
									item.label.length > maxContextMenuTextLength)
							) {
								throw new Error('Context menu role labels must be non-empty strings.');
							}
							if (item.enabled !== undefined && typeof item.enabled !== 'boolean') {
								throw new Error('Context menu enabled values must be boolean.');
							}
							return {
								role: item.role,
								label: item.label,
								...(item.enabled === undefined ? {} : { enabled: item.enabled }),
							};
						}
						if (
							item.type !== undefined &&
							item.type !== 'item'
						) {
							throw new Error(`Unsupported context menu item type: ${item.type}`);
						}
						if (
							typeof item.id !== 'string' ||
							typeof item.label !== 'string' ||
							!item.id.trim() ||
							!item.label.trim() ||
							item.id.length > maxContextMenuTextLength ||
							item.label.length > maxContextMenuTextLength
						) {
							throw new Error('Context menu items require an id and label.');
						}
						if (
							item.accelerator !== undefined &&
							(typeof item.accelerator !== 'string' ||
								!item.accelerator.trim() ||
								item.accelerator.length > maxContextMenuTextLength)
						) {
							throw new Error('Context menu accelerators must be non-empty strings.');
						}
						if (item.enabled !== undefined && typeof item.enabled !== 'boolean') {
							throw new Error('Context menu enabled values must be boolean.');
						}
						return {
							id: item.id,
							label: item.label.replaceAll('&', '&&'),
							accelerator: item.accelerator,
							enabled: item.enabled ?? true,
							click: () => {
								selectedId = item.id;
							},
						};
					});
					const template = build(items);

					const menu = ElectronMenu.buildFromTemplate(template);
					menu.once('menu-will-close', () => {
						setImmediate(() => resolve(selectedId));
					});
					menu.popup({ window: win });
				});
			}, WindowChannels.showContextMenu)
		);

		ipcMain.handle(
			WindowChannels.confirmSignOut,
			wrapIpcHandler(async (event) => {
				if (!trusted(event)) throw new Error('Privileged IPC is unavailable to this renderer.');
				const win = BrowserWindow.fromWebContents(event.sender);
				const result = win
					? await dialog.showMessageBox(win, {
							type: 'warning',
							title: phrase('signOut'),
							message: phrase('signOutSure'),
							detail: phrase('signOutDetail'),
							buttons: [phrase('cancel'), phrase('signOutButton')],
							defaultId: 0,
							cancelId: 0,
						})
					: await dialog.showMessageBox({
							type: 'warning',
							title: phrase('signOut'),
							message: phrase('signOutSure'),
							detail: phrase('signOutDetail'),
							buttons: [phrase('cancel'), phrase('signOutButton')],
							defaultId: 0,
							cancelId: 0,
						});
				return result.response === 1;
			}, WindowChannels.confirmSignOut)
		);

		ipcMain.handle(
			WindowChannels.confirmDelete,
			wrapIpcHandler(async (event, message: string, detail: string) => {
				if (!trusted(event)) throw new Error('Privileged IPC is unavailable to this renderer.');
				const options = { type: 'warning' as const, message, detail, buttons: [phrase('cancel'), phrase('delete')], defaultId: 0, cancelId: 0 };
				const win = BrowserWindow.fromWebContents(event.sender);
				const result = win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options);
				return result.response === 1;
			}, WindowChannels.confirmDelete)
		);

		ipcMain.handle(
			WindowChannels.confirmSwitch,
			wrapIpcHandler(async (event, message: string, detail: string, confirmLabel?: string) => {
				if (!trusted(event)) throw new Error('Privileged IPC is unavailable to this renderer.');
				const label = typeof confirmLabel === 'string' && confirmLabel.trim() ? confirmLabel.slice(0, 40) : phrase('switch');
				const options = { type: 'question' as const, message, detail, buttons: [phrase('cancel'), label], defaultId: 1, cancelId: 0 };
				const win = BrowserWindow.fromWebContents(event.sender);
				const result = win ? await dialog.showMessageBox(win, options) : await dialog.showMessageBox(options);
				return result.response === 1;
			}, WindowChannels.confirmSwitch)
		);

		logger.info('WindowIpc', `Registered ${this.name} module`);
	}
}
