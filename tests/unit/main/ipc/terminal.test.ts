import { appPage } from './page';
import { BrowserWindow, ipcMain } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';
import type { EventBus } from '../../../../src/main/event_bus';
import type { AppRegistry } from '../../../../src/main/apps/app_registry';
import { TerminalIpc } from '../../../../src/main/ipc/terminal';
import type { LoggerService } from '../../../../src/main/shared';
import type { PtyManager } from '../../../../src/main/terminal/manager';
import type { WindowContextManager } from '../../../../src/main/window_context';
import { TerminalChannels } from '../../../../src/shared/ipc_channels_definitions';

jest.mock('../../../../src/main/coding/agents/installed', () => ({
	installed: (name: string) => {
		if (name !== 'codex') throw new Error(`The ${name} program is not installed.`);
		return '/bin/codex';
	},
}));

function createEvent(): IpcMainInvokeEvent {
	const mainFrame = { ...appPage };
	return {
		sender: { id: 7, mainFrame },
		senderFrame: mainFrame,
	} as unknown as IpcMainInvokeEvent;
}

it('validates create requests and accepts only registered main windows', async () => {
	const manager = {
		create: jest.fn(async (_sender, request) => ({
			...request,
			shell: '/bin/zsh',
			cwd: process.cwd(),
			createdAt: 1,
		})),
		kill: jest.fn(),
		write: jest.fn(),
		resize: jest.fn(),
	} as unknown as PtyManager;
	const logger = { info: jest.fn(), warn: jest.fn() } as unknown as LoggerService;
	const windows = { has: jest.fn(() => true) } as unknown as WindowContextManager;
	const apps = {
		has: jest.fn(() => false),
		resolve: jest.fn(),
	} as unknown as AppRegistry;
	const event = createEvent();
	(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({
		id: 42,
		webContents: event.sender,
	});

	new TerminalIpc().register({ logger, manager, windows, apps }, {} as EventBus);
	const handler = (ipcMain.handle as jest.Mock).mock.calls
		.filter(([channel]) => channel === TerminalChannels.create)
		.at(-1)?.[1];

	await expect(handler(event, { id: 'terminal-valid', cols: 80, rows: 24 })).resolves.toMatchObject(
		{
			success: true,
			data: { id: 'terminal-valid', shell: '/bin/zsh' },
		}
	);
	await expect(handler(event, { id: 'bad', cols: Number.NaN, rows: 0 })).resolves.toMatchObject({
		success: false,
		error: { message: 'Terminal session ID is invalid.' },
	});
	const chat = { id: 'chat-12345678', session: 'chat-12345678', program: 'claude', cols: 80, rows: 24 };
	await expect(handler(event, chat)).resolves.toMatchObject({ success: true });
	expect(manager.create).toHaveBeenLastCalledWith(event.sender, chat);
	await expect(handler(event, { ...chat, session: 'chat-other123' })).resolves.toMatchObject({
		success: false,
		error: { message: 'Terminal chat is invalid.' },
	});

	const programs = (ipcMain.handle as jest.Mock).mock.calls
		.filter(([channel]) => channel === TerminalChannels.programs)
		.at(-1)?.[1];
	await expect(programs(event)).resolves.toEqual({ success: true, data: ['codex'] });

	(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({ id: 42, webContents: { id: 7 } });
	await expect(handler(event, { id: 'terminal-child', cols: 80, rows: 24 })).resolves.toMatchObject(
		{
			success: false,
			error: { message: 'Terminal IPC is unavailable to this renderer.' },
		}
	);

	(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue(null);
	await expect(
		handler(event, { id: 'terminal-denied', cols: 80, rows: 24 })
	).resolves.toMatchObject({
		success: false,
		error: { message: 'Terminal IPC is unavailable to this renderer.' },
	});
});

it('rejects terminal creation from app views', async () => {
	const manager = {
		create: jest.fn(async (_sender, request) => ({
			...request,
			shell: '/bin/zsh',
			cwd: process.cwd(),
			createdAt: 1,
		})),
	} as unknown as PtyManager;
	const logger = { info: jest.fn(), warn: jest.fn() } as unknown as LoggerService;
	const windows = { has: jest.fn(() => false) } as unknown as WindowContextManager;
	const apps = {
		has: () => true,
	} as unknown as AppRegistry;

	new TerminalIpc().register({ logger, manager, windows, apps }, {} as EventBus);
	const handler = (ipcMain.handle as jest.Mock).mock.calls
		.filter(([channel]) => channel === TerminalChannels.create)
		.at(-1)?.[1];
	const event = createEvent();
	(BrowserWindow.fromWebContents as jest.Mock).mockClear();

	await expect(handler(event, { id: 'terminal-coding', cols: 80, rows: 24 })).resolves.toMatchObject(
		{
			success: false,
			error: { message: 'Terminal IPC is unavailable to app views.' },
		}
	);
	expect(manager.create).not.toHaveBeenCalled();
});

it('detaches a main window from a terminal it names by a valid id', () => {
	const manager = { detach: jest.fn() } as unknown as PtyManager;
	const logger = { info: jest.fn(), warn: jest.fn() } as unknown as LoggerService;
	const windows = { has: jest.fn(() => true) } as unknown as WindowContextManager;
	const apps = { has: jest.fn(() => false) } as unknown as AppRegistry;
	const event = createEvent();
	(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({ id: 42, webContents: event.sender });

	new TerminalIpc().register({ logger, manager, windows, apps }, {} as EventBus);
	const detach = (ipcMain.on as jest.Mock).mock.calls.filter(([channel]) => channel === TerminalChannels.detach).at(-1)?.[1];

	detach(event, { id: 'chat-12345678' });
	expect(manager.detach).toHaveBeenCalledWith(7, 'chat-12345678');
	detach(event, { id: 'bad' });
	(apps.has as jest.Mock).mockReturnValue(true);
	detach(event, { id: 'chat-12345678' });
	expect(manager.detach).toHaveBeenCalledTimes(1);
	expect(logger.warn).toHaveBeenCalledTimes(2);
});
