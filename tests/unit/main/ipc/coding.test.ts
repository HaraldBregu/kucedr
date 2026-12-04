import { BrowserWindow, dialog, ipcMain, shell } from 'electron';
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

it('streams Coding app runs back to the originating view and scopes cancellation', async () => {
	const send = jest
		.fn()
		.mockResolvedValue({ projectId: 'project-1', sessionId: 'session-1', output: 'reply' });
	const cancel = jest.fn().mockReturnValue(true);
	const request = { projectId: 'project-1', mode: 'agent', input: 'prompt' } as const;
	const coding = {
		getSettings: jest.fn().mockReturnValue({ runtime: 'pi' }),
		send,
		cancel,
	} as unknown as Coding;
	const appRegistry = {
		has: jest.fn().mockReturnValue(true),
		resolve: jest.fn().mockReturnValue('coder'),
	};
	const sender = {
		id: 23,
		send: jest.fn(),
		isDestroyed: jest.fn(() => false),
		once: jest.fn(),
		removeListener: jest.fn(),
	};
	new CodingIpc().register(
		{ coding, sessions: {} as never, appRegistry: appRegistry as never, windows: windows as never },
		{} as EventBus
	);
	const handler = (channel: string) =>
		(ipcMain.handle as jest.Mock).mock.calls.find(([registered]) => registered === channel)?.[1];

	await expect(handler(CodingChannels.getSettings)({ sender })).resolves.toEqual({
		success: true,
		data: { runtime: 'pi' },
	});
	await expect(handler(CodingChannels.send)({ sender }, request, 'run-1')).resolves.toEqual({
		success: true,
		data: { projectId: 'project-1', sessionId: 'session-1', output: 'reply' },
	});
	expect(send).toHaveBeenCalledWith(23, 'run-1', request, expect.any(Function));
	send.mock.calls[0][3]({
		type: 'status',
		runId: 'run-1',
		projectId: 'project-1',
		sessionId: 'session-1',
		status: 'started',
	});
	expect(sender.send).toHaveBeenCalledWith(CodingChannels.response, {
		type: 'status',
		runId: 'run-1',
		projectId: 'project-1',
		sessionId: 'session-1',
		status: 'started',
	});
	expect(sender.once).toHaveBeenCalledWith('destroyed', expect.any(Function));
	expect(sender.removeListener).toHaveBeenCalledWith('destroyed', expect.any(Function));

	await expect(handler(CodingChannels.cancel)({ sender }, 'run-1')).resolves.toEqual({
		success: true,
		data: true,
	});
	expect(cancel).toHaveBeenCalledWith('run-1', 23);
});

it('loads and saves Coder layout through trusted IPC', async () => {
	const layout = {
		sidebarOpen: false,
		viewerOpen: true,
		sidebarWidth: 320,
		viewerWidth: 480,
	};
	const coding = {
		getLayout: jest.fn().mockReturnValue(layout),
		saveLayout: jest.fn().mockReturnValue(layout),
	} as unknown as Coding;
	const appRegistry = {
		has: jest.fn().mockReturnValue(true),
		resolve: jest.fn().mockReturnValue('coder'),
	};
	new CodingIpc().register(
		{ coding, sessions: {} as never, appRegistry: appRegistry as never, windows: windows as never },
		{} as EventBus
	);
	const handler = (channel: string) =>
		(ipcMain.handle as jest.Mock).mock.calls.find(([registered]) => registered === channel)?.[1];
	const event = { sender: { id: 23 } };
	expect(await handler(CodingChannels.getLayout)(event)).toEqual({ success: true, data: layout });
	expect(await handler(CodingChannels.saveLayout)(event, layout)).toEqual({
		success: true,
		data: layout,
	});
	expect(coding.saveLayout).toHaveBeenCalledWith(layout);
	expect(await handler(CodingChannels.saveLayout)(event, { ...layout, viewerWidth: -1 })).toEqual(
		expect.objectContaining({ success: false })
	);
});

it('creates main-owned workspaces without a folder picker and reads their sessions', async () => {
	const selectedProject = {
		id: 'project-1',
		name: 'project',
		directory: '/project',
		kind: 'external',
		createdAt: '2026-08-20T10:00:00.000Z',
		lastOpenedAt: '2026-08-20T10:00:00.000Z',
		available: true,
	};
	const coding = {
		listProjects: jest.fn().mockReturnValue([selectedProject]),
		addProject: jest.fn().mockReturnValue(selectedProject),
		listSessions: jest.fn().mockResolvedValue([]),
		renameSession: jest.fn().mockResolvedValue({ id: 'session-1', title: 'Renamed' }),
		deleteSession: jest.fn().mockResolvedValue(true),
		getProjectInstructions: jest.fn().mockResolvedValue({ projectId: 'project-1' }),
		saveProjectInstructions: jest.fn().mockResolvedValue({ projectId: 'project-1' }),
	} as unknown as Coding;
	const appRegistry = {
		has: jest.fn().mockReturnValue(true),
		resolve: jest.fn().mockReturnValue('coder'),
	};
	const sender = { id: 23 };
	(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue(undefined);
	(dialog.showOpenDialog as jest.Mock).mockResolvedValue({
		canceled: false,
		filePaths: ['/project'],
	});
	new CodingIpc().register(
		{ coding, sessions: {} as never, appRegistry: appRegistry as never, windows: windows as never },
		{} as EventBus
	);
	const handler = (channel: string) =>
		(ipcMain.handle as jest.Mock).mock.calls.find(([registered]) => registered === channel)?.[1];

	await expect(handler(CodingChannels.addProject)({ sender })).resolves.toEqual({
		success: true,
		data: selectedProject,
	});
	expect(coding.addProject).toHaveBeenCalledWith();
	const configuration = { name: 'Named workspace' };
	await expect(handler(CodingChannels.addProject)({ sender }, configuration)).resolves.toEqual({
		success: true, data: selectedProject,
	});
	expect(coding.addProject).toHaveBeenLastCalledWith(configuration);
	(coding.addProject as jest.Mock).mockClear();
	await expect(handler(CodingChannels.addProject)({ sender }, { name: ' ' })).resolves.toEqual(
		expect.objectContaining({ success: false })
	);
	expect(coding.addProject).not.toHaveBeenCalled();
	expect(dialog.showOpenDialog).not.toHaveBeenCalled();
	await expect(handler(CodingChannels.listProjects)({ sender })).resolves.toEqual({
		success: true,
		data: [selectedProject],
	});
	await expect(handler(CodingChannels.listSessions)({ sender }, ' project-1 ')).resolves.toEqual({
		success: true,
		data: [],
	});
	expect(coding.listSessions).toHaveBeenCalledWith('project-1');
	await expect(handler(CodingChannels.openProject)({ sender }, ' project-1 ')).resolves.toEqual({
		success: true,
		data: undefined,
	});
	expect(shell.openPath).toHaveBeenCalledWith('/project');
	await expect(
		handler(CodingChannels.renameSession)({ sender }, ' project-1 ', ' session-1 ', ' Renamed ')
	).resolves.toEqual({ success: true, data: { id: 'session-1', title: 'Renamed' } });
	expect(coding.renameSession).toHaveBeenCalledWith('project-1', 'session-1', 'Renamed');
	await expect(
		handler(CodingChannels.deleteSession)({ sender }, ' project-1 ', ' session-1 ')
	).resolves.toEqual({ success: true, data: true });
	expect(coding.deleteSession).toHaveBeenCalledWith('project-1', 'session-1');
	await expect(
		handler(CodingChannels.getProjectInstructions)({ sender }, ' project-1 ')
	).resolves.toEqual({ success: true, data: { projectId: 'project-1' } });
	expect(coding.getProjectInstructions).toHaveBeenCalledWith('project-1', undefined);
	const update = { content: '  keep whitespace\n', expectedRevision: 'revision-1' };
	await expect(
		handler(CodingChannels.saveProjectInstructions)({ sender }, ' project-1 ', update)
	).resolves.toEqual({ success: true, data: { projectId: 'project-1' } });
	expect(coding.saveProjectInstructions).toHaveBeenCalledWith('project-1', update, undefined);
});

it('restricts project instruction files to trusted callers and validates updates', async () => {
	const coding = {
		getProjectInstructions: jest.fn().mockResolvedValue({ projectId: 'project-1' }),
		saveProjectInstructions: jest.fn().mockResolvedValue({ projectId: 'project-1' }),
	} as unknown as Coding;
	const appRegistry = {
		has: jest.fn().mockReturnValue(true),
		resolve: jest.fn().mockReturnValue('coder'),
	};
	const sender = { id: 23 };
	new CodingIpc().register(
		{ coding, sessions: {} as never, appRegistry: appRegistry as never, windows: windows as never },
		{} as EventBus
	);
	const handler = (channel: string) =>
		(ipcMain.handle as jest.Mock).mock.calls.find(([registered]) => registered === channel)?.[1];

	await expect(
		handler(CodingChannels.saveProjectInstructions)({ sender }, 'project-1', {
			content: 'content',
			expectedRevision: '',
		})
	).resolves.toEqual(expect.objectContaining({ success: false }));
	expect(coding.saveProjectInstructions).not.toHaveBeenCalled();

	appRegistry.has.mockReturnValue(false);
	await expect(
		handler(CodingChannels.getProjectInstructions)({ sender }, 'project-1')
	).resolves.toEqual(
		expect.objectContaining({
			success: false,
			error: expect.objectContaining({
				message: 'Privileged IPC is restricted to the main frame.',
			}),
		})
	);
	expect(coding.getProjectInstructions).not.toHaveBeenCalled();
});

it('rejects Coding access from other apps', async () => {
	const coding = { getSettings: jest.fn(), send: jest.fn() } as unknown as Coding;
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
	const send = (ipcMain.handle as jest.Mock).mock.calls.find(
		([channel]) => channel === CodingChannels.send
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
	await expect(send({ sender }, 'prompt', 'run-1')).resolves.toEqual(
		expect.objectContaining({ success: false })
	);
	expect(coding.send).not.toHaveBeenCalled();
	await expect(listModels({ sender })).resolves.toEqual(
		expect.objectContaining({ success: false })
	);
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
	const mainFrame = {};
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

it.each([
	[CodingChannels.createProjectFile, 'createProjectFile', ['notes.md']],
	[CodingChannels.getProjectInstructions, 'getProjectInstructions', []],
	[
		CodingChannels.saveProjectInstructions,
		'saveProjectInstructions',
		[{ content: 'Instructions', expectedRevision: 'revision-1' }],
	],
])(
	'allows native Coder project access through %s and rejects untrusted callers',
	async (channel, method, args) => {
		const operation = jest.fn().mockResolvedValue({ projectId: 'project-1' });
		const coding = { [method as string]: operation } as unknown as Coding;
		const appRegistry = {
			has: jest.fn().mockReturnValue(false),
			resolve: jest.fn().mockReturnValue('unrelated'),
		};
		const mainFrame = {};
		const sender = { id: 23, mainFrame };
		const event = { sender, senderFrame: mainFrame };
		(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({ id: 1, webContents: sender });
		new CodingIpc().register(
			{ coding, sessions: {} as never, appRegistry: appRegistry as never, windows: windows as never },
			{} as EventBus
		);
		const handler = (ipcMain.handle as jest.Mock).mock.calls.find(
			([registered]) => registered === channel
		)?.[1];

		await expect(handler(event, ' project-1 ', ...args)).resolves.toEqual({
			success: true,
			data: { projectId: 'project-1' },
		});
		expect(operation).toHaveBeenCalledWith(
			'project-1',
			...args,
			...(channel === CodingChannels.createProjectFile ? [] : [undefined])
		);
		operation.mockClear();

		windows.has.mockReturnValue(false);
		await expect(handler(event, 'project-1', ...args)).resolves.toEqual(
			expect.objectContaining({ success: false })
		);
		windows.has.mockReturnValue(true);
		await expect(handler({ sender, senderFrame: {} }, 'project-1', ...args)).resolves.toEqual(
			expect.objectContaining({ success: false })
		);
		appRegistry.has.mockReturnValue(true);
		await expect(handler(event, 'project-1', ...args)).resolves.toEqual(
			expect.objectContaining({ success: false })
		);
		expect(operation).not.toHaveBeenCalled();
	}
);


it('validates workspace updates at the trusted IPC boundary', async () => {
	const updateProject = jest.fn().mockReturnValue({ id: 'project-1', name: 'Updated' });
	const coding = { updateProject } as unknown as Coding;
	const appRegistry = { has: jest.fn().mockReturnValue(true), resolve: jest.fn().mockReturnValue('coder') };
	new CodingIpc().register({ coding, sessions: {} as never, appRegistry: appRegistry as never, windows: windows as never }, {} as EventBus);
	const handler = (ipcMain.handle as jest.Mock).mock.calls.find(([channel]) => channel === CodingChannels.updateProject)![1];
	const event = { sender: { id: 23 } };
	expect(await handler(event, ' project-1 ', { name: 'Updated' })).toEqual({ success: true, data: { id: 'project-1', name: 'Updated' } });
	expect(updateProject).toHaveBeenCalledWith('project-1', { name: 'Updated' });
	expect(await handler(event, '', { name: 'Updated' })).toMatchObject({ success: false });
	expect(await handler(event, 'project-1', { name: '' })).toMatchObject({ success: false });
	expect(updateProject).toHaveBeenCalledTimes(1);
});
