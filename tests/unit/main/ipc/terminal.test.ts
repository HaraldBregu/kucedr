import { appPage } from './page';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { app, BrowserWindow, ipcMain, shell } from 'electron';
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

describe('what a window sends', () => {
	const id = 'terminal-12345678';
	const manager = { create: jest.fn(async (_sender: unknown, request: object) => request), kill: jest.fn(() => true), write: jest.fn(), resize: jest.fn() };
	const logger = { info: jest.fn(), warn: jest.fn() };
	const event = createEvent();
	const call = (channel: string, value?: unknown, from: object = event): Promise<{ success: boolean; data?: unknown; error?: { message: string } }> =>
		(ipcMain.handle as jest.Mock).mock.calls.filter(([name]) => name === channel).at(-1)![1](from, value);
	const tell = (channel: string, value: unknown, from: object = event): void => (ipcMain.on as jest.Mock).mock.calls.filter(([name]) => name === channel).at(-1)![1](from, value);
	let root: string;

	beforeEach(() => {
		root = mkdtempSync(path.join(tmpdir(), 'terminal-ipc-'));
		(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({ id: 42, webContents: event.sender });
		new TerminalIpc().register(
			{ logger: logger as unknown as LoggerService, manager: manager as unknown as PtyManager, windows: { has: () => true } as unknown as WindowContextManager, apps: { has: () => false } as unknown as AppRegistry },
			{} as EventBus
		);
	});
	afterEach(() => rmSync(root, { recursive: true, force: true }));

	it('starts no terminal with a program, shell, folder or size that is none', async () => {
		const base = { id, cols: 80, rows: 24 };
		for (const wrong of [
			{ program: 'rm' },
			{ program: '/bin/sh' },
			{ shell: '/bin/sh -c id' },
			{ shell: '../zsh' },
			{ cwd: '' },
			{ cwd: '/tmp\0/x' },
			{ cwd: 'x'.repeat(4097) },
			{ cols: 0 },
			{ rows: 1001 },
			{ cols: 80.5 },
			{ rows: '24' },
			{ session: 'chat-12345678' },
			{ id: '-terminal-1' },
			{ id: '../../terminal' },
		])
			await expect(call(TerminalChannels.create, { ...base, ...wrong })).resolves.toMatchObject({ success: false });
		for (const wrong of [undefined, null, 'x', [base]]) await expect(call(TerminalChannels.create, wrong)).resolves.toMatchObject({ success: false });
		expect(manager.create).not.toHaveBeenCalled();
	});

	it('starts one with nothing but what it may name, and is told of a screen reader', async () => {
		Object.assign(app, { accessibilitySupportEnabled: true });
		try {
			await expect(call(TerminalChannels.create, { id, cols: 80, rows: 24, cwd: '/tmp', shell: 'zsh', env: { A: '1' }, args: ['-c'] })).resolves.toEqual({ success: true, data: { id, cols: 80, rows: 24, cwd: '/tmp', shell: 'zsh', reader: true } });
		} finally {
			Reflect.deleteProperty(app, 'accessibilitySupportEnabled');
		}
	});

	it('is typed and sized as it is, and dropped with a note when it is wrong', () => {
		tell(TerminalChannels.write, { id, data: 'ls\r' });
		tell(TerminalChannels.resize, { id, cols: 100, rows: 30 });
		expect(manager.write.mock.calls).toEqual([[7, id, 'ls\r']]);
		expect(manager.resize.mock.calls).toEqual([[7, id, 100, 30]]);
		for (const data of ['', 5, 'x'.repeat(1024 * 1024 + 1)]) tell(TerminalChannels.write, { id, data });
		tell(TerminalChannels.write, { id, data: 'x' }, { ...event, senderFrame: { ...appPage } });
		tell(TerminalChannels.resize, { id, cols: 0, rows: 30 });
		expect(manager.write).toHaveBeenCalledTimes(1);
		expect(manager.resize).toHaveBeenCalledTimes(1);
		expect(logger.warn).toHaveBeenCalledTimes(5);
	});

	it('that is a frame inside the page gets nothing', async () => {
		const frame = { ...event, senderFrame: { ...appPage } };
		for (const [channel, value] of [
			[TerminalChannels.create, { id, cols: 80, rows: 24 }],
			[TerminalChannels.kill, { id }],
			[TerminalChannels.programs, undefined],
			[TerminalChannels.shells, undefined],
			[TerminalChannels.locate, { cwd: root, paths: ['a'] }],
			[TerminalChannels.reveal, root],
		] as const)
			await expect(call(channel, value, frame)).resolves.toMatchObject({ success: false, error: { message: 'Terminal IPC is restricted to the main frame.' } });
		expect(manager.create).not.toHaveBeenCalled();
		expect(manager.kill).not.toHaveBeenCalled();
	});

	it('finds the files a terminal names, a few at a time', async () => {
		writeFileSync(path.join(root, 'a.ts'), '');
		await expect(call(TerminalChannels.locate, { cwd: root, paths: ['a.ts', 'b.ts'] })).resolves.toEqual({ success: true, data: [{ path: path.join(root, 'a.ts'), folder: false }, null] });
		for (const wrong of [{ cwd: 'relative', paths: ['a.ts'] }, { cwd: root, paths: 'a.ts' }, { cwd: root, paths: Array(65).fill('a.ts') }, { cwd: root, paths: ['a\0'] }, { cwd: root, paths: [5] }])
			await expect(call(TerminalChannels.locate, wrong)).resolves.toMatchObject({ success: false });
	});

	it('shows a file in its folder only when it is there', async () => {
		const show = jest.fn();
		Object.assign(shell, { showItemInFolder: show });
		try {
			writeFileSync(path.join(root, 'a.ts'), '');
			await expect(call(TerminalChannels.reveal, path.join(root, 'a.ts'))).resolves.toMatchObject({ success: true });
			await expect(call(TerminalChannels.reveal, path.join(root, 'b.ts'))).resolves.toMatchObject({ success: false });
			await expect(call(TerminalChannels.reveal, 'a.ts')).resolves.toMatchObject({ success: false });
			expect(show.mock.calls).toEqual([[path.join(root, 'a.ts')]]);
		} finally {
			Reflect.deleteProperty(shell, 'showItemInFolder');
		}
	});

	it('ends the terminal it names as its own window', async () => {
		await expect(call(TerminalChannels.kill, { id })).resolves.toEqual({ success: true, data: true });
		expect(manager.kill).toHaveBeenCalledWith(7, id);
		await expect(call(TerminalChannels.kill, { id: 'x' })).resolves.toMatchObject({ success: false });
		expect(manager.kill).toHaveBeenCalledTimes(1);
	});
});
