import { appPage } from './page';
import { BrowserWindow, ipcMain } from 'electron';
import { CodingIpc } from '../../../../src/main/ipc/coding';
import { AgentChannels, CodingChannels, WindowChannels } from '../../../../src/shared/ipc_channels_definitions';
import type { Coding } from '../../../../src/main/coding';
import type { EventBus } from '../../../../src/main/event_bus';

const mockNotification = { supported: true, enabled: true, shown: [] as { options: { title: string; body: string }; click: () => void }[] };
jest.mock('electron', () => ({
	...jest.requireActual('electron'),
	Notification: class {
		static isSupported = (): boolean => mockNotification.supported;
		private click = (): void => undefined;
		constructor(private readonly options: { title: string; body: string }) {}
		on(_name: string, click: () => void): void {
			this.click = click;
		}
		show(): void {
			mockNotification.shown.push({ options: this.options, click: () => this.click() });
		}
	},
}));
jest.mock('../../../../src/main/settings_store', () => ({ getNotificationsEnabled: () => mockNotification.enabled, getLanguage: () => 'en' }));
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

describe('the coding sessions in Activity', () => {
	const setup = (has = false) => {
		const mainFrame = { ...appPage };
		const sender = { id: 8, mainFrame, send: jest.fn(), isDestroyed: () => false, once: jest.fn(), removeListener: jest.fn() };
		const sessions = {
			activity: jest.fn(() => ({ sessions: [], approvals: [] })),
			respond: jest.fn(() => true),
			stopSession: jest.fn(() => true),
			resume: jest.fn(async () => true),
			message: jest.fn(async () => true),
			remove: jest.fn(async () => true),
			log: jest.fn(async () => ({})),
		} as Record<string, jest.Mock> & { onChange?: () => void; onApproval?: (approval: object) => void };
		const coding = { setApiKey: jest.fn(), answerLogin: jest.fn(() => true), disconnect: jest.fn(async () => undefined), saveSettings: jest.fn(), cancelLogin: jest.fn() };
		const bus = { broadcastToWindows: jest.fn() };
		(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({ id: 1, webContents: sender });
		new CodingIpc().register(
			{ coding: coding as never, sessions: sessions as never, appRegistry: { has: () => has, resolve: () => 'coder' } as never, windows: windows as never },
			bus as never
		);
		const call = (channel: string, ...args: unknown[]): Promise<{ success: boolean; data?: unknown }> =>
			(ipcMain.handle as jest.Mock).mock.calls.find(([name]) => name === channel)![1]({ sender, senderFrame: mainFrame }, ...args);
		return { sessions, coding, bus, call, sender };
	};

	it('are managed from a main window and never from an app, the Coding app included', async () => {
		const calls: [string, ...unknown[]][] = [
			[CodingChannels.activity],
			[CodingChannels.activityRespond, 'q1', true],
			[CodingChannels.activityStop, 's1'],
			[CodingChannels.activityResume, 's1'],
			[CodingChannels.activitySend, 's1', 'Hi'],
			[CodingChannels.activityDelete, 's1'],
			[CodingChannels.activityLog, 's1'],
		];
		const app = setup(true);
		for (const [channel, ...args] of calls) await expect(app.call(channel, ...args)).resolves.toMatchObject({ success: false });
		for (const method of Object.values(app.sessions)) if (jest.isMockFunction(method)) expect(method).not.toHaveBeenCalled();
		(ipcMain.handle as jest.Mock).mockClear();
		const window = setup();
		for (const [channel, ...args] of calls) await expect(window.call(channel, ...args)).resolves.toMatchObject({ success: true });
	});

	it('take only a clear yes for a yes, and no empty message', async () => {
		const { sessions, call } = setup();
		await call(CodingChannels.activityRespond, 'q1', 'true');
		await call(CodingChannels.activityRespond, 'q2', true);
		expect(sessions.respond.mock.calls).toEqual([['q1', false], ['q2', true]]);
		for (const text of ['  ', '', 5, undefined]) await expect(call(CodingChannels.activitySend, 's1', text)).resolves.toMatchObject({ success: false });
		await call(CodingChannels.activitySend, 's1', ' Use tabs ');
		expect(sessions.message.mock.calls).toEqual([['s1', 'Use tabs']]);
	});

	it('take no key, answer or account that is not text', async () => {
		const { coding, call } = setup();
		await expect(call(CodingChannels.setApiKey, 'k', 'claude', { id: 'openai' })).resolves.toMatchObject({ success: false });
		await expect(call(CodingChannels.answerLogin, 5)).resolves.toMatchObject({ success: false });
		await expect(call(CodingChannels.answerLogin, 'a', 5)).resolves.toMatchObject({ success: false });
		await expect(call(CodingChannels.disconnect, 'claude', 5)).resolves.toMatchObject({ success: false });
		await expect(call(CodingChannels.saveSettings, { runtime: 'claude', toolMode: 'everything' })).resolves.toMatchObject({ success: false });
		for (const method of Object.values(coding)) expect(method).not.toHaveBeenCalled();
		await call(CodingChannels.answerLogin, 'a', 'openai');
		expect(coding.answerLogin).toHaveBeenCalledWith(8, 'a', 'openai');
	});

	it('cancel the sign-in of a window that closes', async () => {
		const { coding, call, sender } = setup();
		let done!: (value: object) => void;
		Object.assign(coding, { connect: () => new Promise((resolve) => (done = resolve)) });
		const signing = call(CodingChannels.connect, 'claude');
		sender.once.mock.calls[0][1]();
		expect(coding.cancelLogin).toHaveBeenCalledWith(8);
		done({ configured: false });
		await signing;
	});

	describe('that wait for a permission', () => {
		const window = { isDestroyed: () => false, show: jest.fn(), focus: jest.fn(), webContents: { send: jest.fn() } };

		beforeEach(() => {
			Object.assign(mockNotification, { supported: true, enabled: true, shown: [] });
			jest.mocked(BrowserWindow.getFocusedWindow).mockReturnValue(null);
			jest.mocked(BrowserWindow.getAllWindows).mockReturnValue([{ isDestroyed: () => true }, window] as never);
		});

		it('notify a user who is elsewhere, and a click opens Activity', () => {
			const { sessions, bus } = setup();
			sessions.onApproval!({ harness: 'Claude' });
			expect(bus.broadcastToWindows).toHaveBeenCalledWith(AgentChannels.sessionsChanged);
			expect(mockNotification.shown).toHaveLength(1);
			const [{ options, click }] = mockNotification.shown;
			expect(options.title).toBe('Claude');
			expect(options.body).toMatch(/\w/);
			click();
			expect(window.show).toHaveBeenCalledTimes(1);
			expect(window.webContents.send).toHaveBeenCalledWith(WindowChannels.openRoute, 'activity');
		});

		it('notify nobody who looks at the app or wants no notifications', () => {
			const { sessions } = setup();
			mockNotification.enabled = false;
			sessions.onApproval!({ harness: 'Claude' });
			Object.assign(mockNotification, { enabled: true, supported: false });
			sessions.onApproval!({ harness: 'Claude' });
			mockNotification.supported = true;
			jest.mocked(BrowserWindow.getFocusedWindow).mockReturnValue(window as never);
			sessions.onApproval!({ harness: 'Claude' });
			expect(mockNotification.shown).toEqual([]);
		});
	});
});
