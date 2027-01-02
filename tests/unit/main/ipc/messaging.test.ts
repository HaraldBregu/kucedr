import { BrowserWindow, ipcMain } from 'electron';
import { MessagingIpc } from '../../../../src/main/ipc/messaging';
import { getMessaging } from '../../../../src/main/messaging/current';
import { getAgentMessaging } from '../../../../src/main/settings_store';
import { AppChannels } from '../../../../src/shared/ipc_channels_definitions';
import { apps, renderer, windows } from './renderer';

jest.mock('../../../../src/main/messaging/current', () => ({ getMessaging: jest.fn() }));

it('turns messages between agents on only for a page of the app and only with yes or no', async () => {
	new MessagingIpc().register({ windows, apps }, {} as never);
	const call = renderer({ ipcMain, BrowserWindow });
	const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
	const before = getAgentMessaging();
	await expect(call(AppChannels.messagingSet, 'yes')).rejects.toThrow();
	jest.mocked(BrowserWindow.fromWebContents).mockReturnValueOnce(null);
	await expect(call(AppChannels.messagingSet, !before)).rejects.toThrow();
	expect(getAgentMessaging()).toBe(before);
	await expect(call(AppChannels.messagingSet, !before)).resolves.toEqual({ enabled: !before, available: false, address: null });
	const sync = jest.fn();
	jest.mocked(getMessaging).mockReturnValue({ sync, status: () => ({ enabled: before, available: true, address: 'a' }) } as never);
	await expect(call(AppChannels.messagingSet, before)).resolves.toEqual({ enabled: before, available: true, address: 'a' });
	expect(sync).toHaveBeenCalledTimes(1);
	error.mockRestore();
});
