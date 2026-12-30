import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const mockHandlers = new Map<string, (event: object, ...args: unknown[]) => Promise<{ success: boolean; data?: unknown; error?: { message: string } }>>();
const mockDialog = { showOpenDialog: jest.fn(), showSaveDialog: jest.fn() };
const mockSync = jest.fn(async (_folder: string) => ({ uploaded: 1, skipped: 0, failed: 0 }));
const mockDownload = jest.fn(async (_id: string, _file: string) => undefined);

jest.mock('electron', () => {
	const { electron } = jest.requireActual<typeof import('../browser/pane')>('../browser/pane');
	return { ...electron, ipcMain: { handle: (channel: string, handler: never) => mockHandlers.set(channel, handler) }, dialog: mockDialog };
});
jest.mock('../../../../src/main/drive/client', () => ({
	DriveClient: class {
		sync = mockSync;
		download = mockDownload;
		downloadInfo = async () => ({ file: {}, name: 'Notes.pdf' });
	},
}));

import { DriveChannels } from '../../../../src/shared/ipc_channels_definitions';
import { DriveIpc } from '../../../../src/main/ipc/drive';
import { phrase } from '../../../../src/main/phrase';
import { Window } from '../browser/pane';
import { appPage } from './page';

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-drive-ipc-'));
let main: Window;

async function call(channel: string, ...args: unknown[]): Promise<unknown> {
	const { webContents } = main;
	const answer = await mockHandlers.get(channel)!({ sender: webContents, senderFrame: webContents.mainFrame }, ...args);
	if (!answer.success) throw new Error(answer.error!.message);
	return answer.data;
}

beforeEach(() => {
	jest.spyOn(console, 'error').mockImplementation(() => undefined);
	main = new Window();
	main.webContents.navigate(appPage.url);
	new DriveIpc().register({ windows: { has: () => true } as never, apps: { has: () => false } as never }, {} as never);
});
afterEach(() => jest.mocked(console.error).mockRestore());
afterAll(() => fs.rmSync(folder, { recursive: true, force: true }));

it('sends only the folder the user picked in the dialog', async () => {
	await expect(call(DriveChannels.sync, os.homedir())).rejects.toThrow(phrase('driveChooseFirst'));
	mockDialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [folder] });
	await expect(call(DriveChannels.chooseFolder)).resolves.toBe(folder);
	await expect(call(DriveChannels.sync, os.homedir())).rejects.toThrow(phrase('driveChooseFirst'));
	expect(mockSync).not.toHaveBeenCalled();
	await expect(call(DriveChannels.sync, folder)).resolves.toMatchObject({ uploaded: 1 });
	expect(mockSync).toHaveBeenCalledWith(folder);
	mockDialog.showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] });
	await call(DriveChannels.chooseFolder);
	await expect(call(DriveChannels.sync, folder)).rejects.toThrow(phrase('driveChooseFirst'));
});

it('saves a file only where the user says', async () => {
	mockDialog.showSaveDialog.mockResolvedValue({ canceled: true, filePath: '' });
	await expect(call(DriveChannels.download, 'one')).resolves.toBe('');
	expect(mockDownload).not.toHaveBeenCalled();
	const file = path.join(folder, 'Notes.pdf');
	mockDialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: file });
	await expect(call(DriveChannels.download, 'one')).resolves.toBe(file);
	expect(mockDialog.showSaveDialog).toHaveBeenLastCalledWith(main, expect.objectContaining({ defaultPath: 'Notes.pdf' }));
	expect(mockDownload).toHaveBeenCalledWith('one', file, {});
});

it('answers no web page', async () => {
	main.webContents.navigate('https://evil.example/');
	for (const channel of mockHandlers.keys()) await expect(call(channel, 'one')).rejects.toThrow('Privileged IPC is restricted to the app pages.');
	expect(mockDialog.showSaveDialog).not.toHaveBeenCalled();
});
