import { randomUUID } from 'node:crypto';
import { BrowserWindow, ipcMain } from 'electron';
import { EveryChat } from '../../../src/main/chats';
import { AgentIpc } from '../../../src/main/ipc/agent';
import { AgentChannels } from '../../../src/shared/ipc_channels_definitions';
import { appPage } from './ipc/page';

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

it('has every window read its chat lists again, once for all chats deleted or archived together', async () => {
	const [here, there, gone] = [false, false, true].map((destroyed) => ({ isDestroyed: () => destroyed, webContents: { send: jest.fn() } }));
	jest.mocked(BrowserWindow.getAllWindows).mockReturnValue([here, there, gone] as never);
	const mainFrame = { ...appPage };
	const sender = { id: 1, mainFrame };
	jest.mocked(BrowserWindow.fromWebContents).mockReturnValue({ id: 7, webContents: sender } as never);
	const agent = { deleteSession: jest.fn(async () => undefined), archiveSession: jest.fn(async () => undefined) };
	const bots = { terminals: {}, hush: jest.fn() };
	const chats = new EveryChat(agent as never, bots as never);
	new AgentIpc().register(
		{ logger: { info: jest.fn() }, agent, bots, chats, windows: { has: () => true }, apps: { has: () => false } } as never,
		{ broadcastToWindows: jest.fn() } as never
	);
	const archive = jest.mocked(ipcMain.handle).mock.calls.find(([name]) => name === AgentChannels.archiveSession)![1];

	await expect(archive({ sender, senderFrame: mainFrame } as never, randomUUID(), true)).resolves.toMatchObject({ success: true });
	await chats.deleteSession(randomUUID());
	expect(here.webContents.send).not.toHaveBeenCalled();
	jest.runOnlyPendingTimers();
	for (const window of [here, there]) expect(window.webContents.send.mock.calls).toEqual([[AgentChannels.sessionsChanged]]);

	await chats.deleteSession(randomUUID());
	jest.runOnlyPendingTimers();
	expect(there.webContents.send).toHaveBeenCalledTimes(2);
	await archive({ sender, senderFrame: mainFrame } as never, randomUUID(), true);
	jest.runOnlyPendingTimers();
	expect(there.webContents.send).toHaveBeenCalledTimes(3);
	expect(gone.webContents.send).not.toHaveBeenCalled();
});
