import { appPage } from './page';
import { BrowserWindow, ipcMain } from 'electron';
import { CodingIpc } from '../../../../src/main/ipc/coding';
import { CodingChannels } from '../../../../src/shared/ipc_channels_definitions';
import type { Coding } from '../../../../src/main/coding';
import type { EventBus } from '../../../../src/main/event_bus';

jest.mock('../../../../src/main/apps/app_bundled', () => ({ isBundledApp: () => true }));

const windows = { has: jest.fn() };

beforeEach(() => {
	jest.clearAllMocks();
	windows.has.mockReturnValue(true);
});

it('rejects Coding access from other apps', async () => {
	const coding = { getSettings: jest.fn(), listModels: jest.fn() } as unknown as Coding;
	const appRegistry = {
		has: jest.fn().mockReturnValue(true),
		resolve: jest.fn().mockReturnValue('demo'),
	};
	new CodingIpc().register(
		{ coding, sessions: {} as never, appRegistry: appRegistry as never, windows: windows as never },
		{} as EventBus
	);
	const getSettings = (ipcMain.handle as jest.Mock).mock.calls.find(
		([channel]) => channel === CodingChannels.getSettings
	)?.[1];
	const listModels = (ipcMain.handle as jest.Mock).mock.calls.find(
		([channel]) => channel === CodingChannels.listModels
	)?.[1];
	const sender = { id: 24 };

	await expect(getSettings({ sender })).resolves.toEqual(
		expect.objectContaining({
			success: false,
			error: expect.objectContaining({
				message: 'Coding is only available to the Coding app.',
			}),
		})
	);
	await expect(listModels({ sender })).resolves.toEqual(
		expect.objectContaining({ success: false })
	);
	expect(coding.listModels).not.toHaveBeenCalled();
});

it('allows configuration and authentication from the host and Coding app only', async () => {
	const connect = jest.fn((_owner, emit) => {
		emit({ type: 'progress', message: 'Waiting' });
		return Promise.resolve({ configured: true, type: 'oauth' });
	});
	const coding = {
		saveSettings: jest.fn((settings) => settings),
		listModels: jest.fn().mockResolvedValue({ providers: [] }),
		connect,
		cancelLogin: jest.fn().mockReturnValue(true),
		disconnect: jest.fn().mockResolvedValue(undefined),
	} as unknown as Coding;
	const appRegistry = { has: jest.fn().mockReturnValue(false) };
	const mainFrame = { ...appPage };
	const sender = {
		id: 8,
		mainFrame,
		send: jest.fn(),
		isDestroyed: jest.fn(() => false),
		once: jest.fn(),
		removeListener: jest.fn(),
	};
	const event = { sender, senderFrame: mainFrame };
	(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({ id: 1, webContents: sender });
	new CodingIpc().register(
		{ coding, sessions: {} as never, appRegistry: appRegistry as never, windows: windows as never },
		{} as EventBus
	);
	const handler = (channel: string) =>
		(ipcMain.handle as jest.Mock).mock.calls.find(([registered]) => registered === channel)?.[1];

	await expect(handler(CodingChannels.connect)(event)).resolves.toEqual({
		success: true,
		data: { configured: true, type: 'oauth' },
	});
	expect(connect).toHaveBeenCalledWith(8, expect.any(Function), undefined);
	expect(sender.send).toHaveBeenCalledWith(CodingChannels.authEvent, {
		type: 'progress',
		message: 'Waiting',
	});
	expect(sender.once).toHaveBeenCalledWith('destroyed', expect.any(Function));
	expect(sender.removeListener).toHaveBeenCalledWith('destroyed', expect.any(Function));

	appRegistry.has.mockReturnValue(true);
	(appRegistry as { resolve?: jest.Mock }).resolve = jest.fn().mockReturnValue('coder');
	await expect(handler(CodingChannels.listModels)(event)).resolves.toEqual({
		success: true,
		data: { providers: [] },
	});
	expect(coding.listModels).toHaveBeenCalled();

	(appRegistry.resolve as jest.Mock).mockReturnValue('demo');
	await expect(handler(CodingChannels.listModels)(event)).resolves.toEqual(
		expect.objectContaining({ success: false })
	);
});
