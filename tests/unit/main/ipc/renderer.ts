import type { ipcMain as IpcMain, BrowserWindow as Window } from 'electron';
import { appPage } from './page';

const mainFrame = { ...appPage };
const sender = { id: 1, mainFrame, isDestroyed: () => false, send: jest.fn() };
export const appWindow = { id: 1, webContents: sender, isDestroyed: () => false };
export const appEvent = { sender, senderFrame: mainFrame };
export const windows = { has: () => true } as never;
export const apps = { has: () => false } as never;

export function renderer(electron: { ipcMain: typeof IpcMain; BrowserWindow: typeof Window }) {
	(electron.BrowserWindow.fromWebContents as unknown as jest.Mock).mockReturnValue(appWindow);
	return async (channel: string, ...args: unknown[]): Promise<unknown> => {
		const call = (electron.ipcMain.handle as unknown as jest.Mock).mock.calls.find(([name]) => name === channel);
		if (!call) throw new Error(`No handler for ${channel}.`);
		const answer = await call[1](appEvent, ...args);
		if (!answer.success) throw new Error(answer.error.message);
		return answer.data;
	};
}
