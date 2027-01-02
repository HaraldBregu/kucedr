import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BrowserWindow, dialog, ipcMain, Menu } from 'electron';
import type { IpcMainInvokeEvent, MenuItemConstructorOptions } from 'electron';

import type { EventBus } from '../../../../src/main/event_bus';
import { WindowIpc } from '../../../../src/main/ipc/window';
import type { LoggerService } from '../../../../src/main/shared';
import { openAppWindows } from '../../../../src/main/apps/app_render';
import type { AppRegistry } from '../../../../src/main/apps/app_registry';
import { paneWindows } from '../../../../src/main/agent/tools/web/browser/pane';
import { boundWorkspaces } from '../../../../src/main/workspaces/bound';
import { createWorkspace } from '../../../../src/main/workspaces/create';
import { WindowChannels } from '../../../../src/shared/ipc_channels_definitions';
import { getWindowSize, setWindowSize } from '../../../../src/main/settings_store';

const appRegistry = {
	resolve: jest.fn(() => 'workspace'),
	has: jest.fn(() => false),
} as unknown as AppRegistry;

beforeEach(() => {
	(appRegistry.resolve as jest.Mock).mockReturnValue('workspace');
	(openAppWindows as Map<string, unknown>).clear();
});

afterEach(() => {
	(openAppWindows as Map<string, unknown>).clear();
	setWindowSize('900x700');
});

it('resizes the calling window and stores its new default size', async () => {
	const win = {
		isMaximized: jest.fn(() => true),
		unmaximize: jest.fn(),
		setSize: jest.fn(),
	};
	Object.assign(BrowserWindow, { fromWebContents: jest.fn(() => win) });
	new WindowIpc().register(
		{ logger: { info: jest.fn() } as unknown as LoggerService, appRegistry },
		{} as EventBus
	);
	const setSize = (ipcMain.handle as jest.Mock).mock.calls.find(
		([channel]) => channel === WindowChannels.setSize
	)?.[1];
	const getSize = (ipcMain.handle as jest.Mock).mock.calls.find(
		([channel]) => channel === WindowChannels.getSize
	)?.[1];
	const event = { sender: {} } as IpcMainInvokeEvent;

	await expect(setSize(event, '1000x700')).resolves.toEqual({ success: true, data: undefined });
	expect(win.unmaximize).toHaveBeenCalledTimes(1);
	expect(win.setSize).toHaveBeenCalledWith(1000, 700, true);
	expect(getWindowSize()).toBe('1000x700');
	await expect(getSize(event)).resolves.toEqual({ success: true, data: '1000x700' });
});

it('shows a native context menu and returns the selected item id', async () => {
	const fromWebContents = jest.fn(() => ({}));
	let builtTemplate: MenuItemConstructorOptions[] = [];
	Object.assign(BrowserWindow, { fromWebContents });

	(Menu.buildFromTemplate as jest.Mock).mockImplementation(
		(template: MenuItemConstructorOptions[]) => {
			builtTemplate = template;
			let close: (() => void) | undefined;
			return {
				once: (_event: string, listener: () => void) => {
					close = listener;
				},
				popup: () => {
					template[0].click?.({} as never, {} as never, {} as never);
					close?.();
				},
			};
		}
	);

	new WindowIpc().register(
		{ logger: { info: jest.fn() } as unknown as LoggerService, appRegistry },
		{} as EventBus
	);
	const handler = (ipcMain.handle as jest.Mock).mock.calls.find(
		([channel]) => channel === WindowChannels.showContextMenu
	)?.[1];

	await expect(
		handler({ sender: {} } as IpcMainInvokeEvent, [
			{ id: 'open', label: 'Open' },
			{ type: 'separator' },
			{ type: 'role', role: 'copy' },
		])
	).resolves.toEqual({ success: true, data: 'open' });
	expect(fromWebContents).toHaveBeenCalledTimes(1);
	expect(builtTemplate[2]).toEqual({ role: 'copy', label: undefined });

	const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);
	await expect(
		handler({ sender: {} } as IpcMainInvokeEvent, [{ type: 'role', role: 'reload' }] as never)
	).resolves.toMatchObject({
		success: false,
		error: { message: 'Unsupported context menu role: reload' },
	});
	errorLog.mockRestore();
});

it('shows a native confirmation before signing out', async () => {
	const window = {};
	Object.assign(BrowserWindow, { fromWebContents: jest.fn(() => window) });
	(dialog.showMessageBox as jest.Mock).mockResolvedValueOnce({ response: 1 });

	new WindowIpc().register(
		{ logger: { info: jest.fn() } as unknown as LoggerService, appRegistry },
		{} as EventBus
	);
	const handler = (ipcMain.handle as jest.Mock).mock.calls.find(
		([channel]) => channel === WindowChannels.confirmSignOut
	)?.[1];

	await expect(handler({ sender: {} } as IpcMainInvokeEvent)).resolves.toEqual({ success: true, data: true });
	expect(dialog.showMessageBox).toHaveBeenCalledWith(
		window,
		expect.objectContaining({
			type: 'warning',
			buttons: ['Cancel', 'Sign out'],
			defaultId: 0,
			cancelId: 0,
		})
	);
});

it('forwards app sidebar widths to the matching navigationbar shell', () => {
	const send = jest.fn();
	const host = {
		isDestroyed: jest.fn(() => false),
		webContents: { send },
	};
	(openAppWindows as Map<string, unknown>).set('workspace', { window: host });
	new WindowIpc().register(
		{ logger: { info: jest.fn() } as unknown as LoggerService, appRegistry },
		{} as EventBus
	);
	const listener = (ipcMain.on as jest.Mock).mock.calls.find(
		([channel]) => channel === WindowChannels.navigationBarSidebarWidthSet
	)?.[1];

	listener({ sender: {} }, 240);

	expect(send).toHaveBeenCalledWith(WindowChannels.navigationBarSidebarWidthChanged, 240);
	(openAppWindows as Map<string, unknown>).delete('workspace');
});

it('forwards navigationbar options to the owning shell and button clicks to its app', () => {
	const shellSend = jest.fn();
	const layout = jest.fn();
	const shellContents = { send: shellSend };
	const appSend = jest.fn();
	const appContents = {
		isDestroyed: jest.fn(() => false),
		send: appSend,
	};
	const host = {
		isDestroyed: jest.fn(() => false),
		webContents: shellContents,
	};
	(openAppWindows as Map<string, unknown>).set('workspace', {
		window: host,
		ready: true,
		contents: appContents,
		navigationBarOptions: null,
		layout,
	});
	new WindowIpc().register(
		{ logger: { info: jest.fn() } as unknown as LoggerService, appRegistry },
		{} as EventBus
	);
	const setOptions = (ipcMain.on as jest.Mock).mock.calls.find(
		([channel]) => channel === WindowChannels.navigationBarOptionsSet
	)?.[1];
	const clickButton = (ipcMain.on as jest.Mock).mock.calls.find(
		([channel]) => channel === WindowChannels.navigationBarButtonClick
	)?.[1];
	const options = {
		title: 'Workspace',
		leftButtons: [
			{
				id: 'toggle-sidebar',
				label: 'Collapse sidebar',
				icon: 'panel-left',
				expanded: true,
			},
		],
		rightButtons: [],
		sidebarOpen: true,
		sidebarWidth: 240,
	};

	setOptions({ sender: appContents }, options);

	expect(layout).toHaveBeenCalledTimes(1);
	expect(shellSend).toHaveBeenCalledWith(WindowChannels.navigationBarOptionsChanged, options);
	clickButton({ sender: appContents }, 'toggle-sidebar');
	expect(appSend).not.toHaveBeenCalled();
	clickButton({ sender: shellContents }, 'toggle-sidebar');
	expect(appSend).toHaveBeenCalledWith(WindowChannels.navigationBarButtonClicked, 'toggle-sidebar');
});

it('rejects malformed navigationbar options and unknown button ids', () => {
	const shellSend = jest.fn();
	const shellContents = { send: shellSend };
	const appSend = jest.fn();
	const appContents = {
		isDestroyed: jest.fn(() => false),
		send: appSend,
	};
	(openAppWindows as Map<string, unknown>).set('workspace', {
		window: { isDestroyed: jest.fn(() => false), webContents: shellContents },
		ready: true,
		contents: appContents,
		navigationBarOptions: null,
	});
	new WindowIpc().register(
		{ logger: { info: jest.fn() } as unknown as LoggerService, appRegistry },
		{} as EventBus
	);
	const setOptions = (ipcMain.on as jest.Mock).mock.calls.find(
		([channel]) => channel === WindowChannels.navigationBarOptionsSet
	)?.[1];
	const clickButton = (ipcMain.on as jest.Mock).mock.calls.find(
		([channel]) => channel === WindowChannels.navigationBarButtonClick
	)?.[1];

	setOptions(
		{ sender: appContents },
		{
			title: 'Workspace',
			leftButtons: [{ id: 'toggle', label: 'Toggle', icon: 'arbitrary-svg' }],
		}
	);
	expect(shellSend).not.toHaveBeenCalled();

	setOptions(
		{ sender: appContents },
		{
			title: 'Workspace',
			leftButtons: [{ id: 'toggle', label: 'Toggle', icon: 'panel-left' }],
		}
	);
	clickButton({ sender: shellContents }, 'unknown');
	expect(appSend).not.toHaveBeenCalled();
});

describe('what a page may ask of a window', () => {
	const main = { openMain: jest.fn(), showRoute: jest.fn(), openStart: jest.fn(), openBots: jest.fn() };
	const heard = (mock: unknown, channel: string) => (mock as jest.Mock).mock.calls.find(([name]) => name === channel)?.[1];
	const mainFrame = {};
	const page = { sender: { mainFrame }, senderFrame: mainFrame };
	const frame = { sender: { mainFrame }, senderFrame: {} };

	beforeEach(() => {
		jest.spyOn(console, 'error').mockImplementation(() => undefined);
		Object.assign(BrowserWindow, { fromWebContents: jest.fn(() => ({})) });
		new WindowIpc().register({ logger: { info: jest.fn() } as unknown as LoggerService, appRegistry, ...main } as never, {} as EventBus);
	});

	it('opens only pages of the app, and only for the app itself', () => {
		const show = heard(ipcMain.on, WindowChannels.showRoute);
		for (const route of ['../../etc', 'https://evil.test', 'bots?x=1', '', 'a'.repeat(201), { route: 'bots' }]) show(page, route);
		show(frame, 'bots/one');
		(appRegistry.has as jest.Mock).mockReturnValueOnce(true);
		show(page, 'bots/one');
		expect(main.showRoute).not.toHaveBeenCalled();

		show(page, 'bots/one');
		expect(main.showRoute).toHaveBeenCalledWith('bots/one', undefined);
		for (const channel of [WindowChannels.openMain, WindowChannels.openStart, WindowChannels.openBots]) heard(ipcMain.on, channel)(frame);
		expect([main.openMain, main.openStart, main.openBots].some((open) => open.mock.calls.length)).toBe(false);
	});

	it('opens a page asked for in the own browser window for the workspace of that browser', () => {
		const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-window-ipc-')));
		const data = process.env.KUCEDR_E2E_DATA_ROOT;
		process.env.KUCEDR_E2E_DATA_ROOT = path.join(folder, 'data');
		fs.mkdirSync(path.join(folder, 'shop'));
		try {
			const { id } = createWorkspace(path.join(folder, 'shop'));
			const sender = { id: 71, mainFrame };
			paneWindows.set(id, { webContents: sender } as never);
			boundWorkspaces.set(71, id);
			heard(ipcMain.on, WindowChannels.showRoute)({ sender, senderFrame: mainFrame }, 'settings/browser');
			expect(main.showRoute.mock.calls).toEqual([['settings/browser', id]]);
		} finally {
			paneWindows.clear();
			boundWorkspaces.clear();
			process.env.KUCEDR_E2E_DATA_ROOT = data;
			fs.rmSync(folder, { recursive: true, force: true });
		}
	});

	it('takes only the second button of a deletion for a yes, and asks nothing for a frame', async () => {
		const confirm = heard(ipcMain.handle, WindowChannels.confirmDelete);
		const ask = jest.mocked(dialog.showMessageBox);
		ask.mockResolvedValueOnce({ response: 0 } as never).mockResolvedValueOnce({ response: 1 } as never);

		await expect(confirm(page, 'Delete?', 'For good')).resolves.toEqual({ success: true, data: false });
		await expect(confirm(page, 'Delete?', 'For good')).resolves.toEqual({ success: true, data: true });
		expect(ask.mock.calls[0].at(-1)).toMatchObject({ defaultId: 0, cancelId: 0 });
		await expect(confirm(frame, 'Delete?', '')).resolves.toMatchObject({ success: false });
		expect(ask).toHaveBeenCalledTimes(2);
	});

	it.each([
		[[]],
		[[{ id: 'a' }]],
		[[{ type: 'role', role: 'toggleDevTools' }]],
		[[{ type: 'submenu', label: 'More', items: [] }]],
		[[{ type: 'submenu', label: 'More', items: Array.from({ length: 1000 }, (_, index) => ({ id: `${index}`, label: 'a' })) }]],
		[[{ id: 'a', label: 'A', enabled: 'yes' }]],
		[[{ id: 'a', label: 'A', accelerator: '' }]],
	])('shows no menu it does not know: %#', async (items) => {
		await expect(heard(ipcMain.handle, WindowChannels.showContextMenu)(page, items)).resolves.toMatchObject({ success: false });
		expect(Menu.buildFromTemplate).not.toHaveBeenCalled();
	});
});
