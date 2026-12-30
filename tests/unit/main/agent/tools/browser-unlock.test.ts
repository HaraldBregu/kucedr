import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-unlock-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;
const mockHandlers = new Map<string, (event: object, ...args: unknown[]) => Promise<{ success: boolean }>>();

jest.mock('electron', () => {
	const { electron } = jest.requireActual<typeof import('../../browser/pane')>('../../browser/pane');
	return { ...electron, ipcMain: { handle: (channel: string, handler: never) => mockHandlers.set(channel, handler) } };
});

import { closeTab } from '../../../../../src/main/agent/tools/web/browser/close';
import { createTab } from '../../../../../src/main/agent/tools/web/browser/create';
import { paneTabs } from '../../../../../src/main/agent/tools/web/browser/pane';
import { addLogins, listLogins, lockPasswords, setPrimary } from '../../../../../src/main/browser/passwords';
import { fillOrUnlock } from '../../../../../src/main/browser/unlock';
import { BrowserIpc } from '../../../../../src/main/ipc/browser';
import { BrowserChannels } from '../../../../../src/shared/ipc_channels_definitions';
import { flush, Window, type Contents } from '../../browser/pane';
import { appPage } from '../../ipc/page';

beforeAll(() => jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] }));
afterAll(() => {
	for (const tab of paneTabs.values()) closeTab(tab);
	jest.useRealTimers();
	fs.rmSync(root, { recursive: true, force: true });
});

it('asks for the primary password as soon as a window shows the page the assistant signs in to, and once', async () => {
	const window = new Window();
	window.webContents.navigate(appPage.url);
	new BrowserIpc().register({ windows: { has: () => true } as never, apps: { has: () => false } as never, detached: {} as never }, {} as never);
	addLogins([{ url: 'https://a.example/', username: 'sam', password: 'correct horse' }]);
	const [{ id }] = listLogins();
	setPrimary('', 'open sesame', false);
	lockPasswords();
	const tab = createTab('chat');
	(tab.view.webContents as unknown as Contents).navigate('https://a.example/');
	const asked = (): unknown[] => window.webContents.send.mock.calls.filter(([channel]) => channel === BrowserChannels.passwordsLocked);
	const show = async (): Promise<void> => {
		const answer = await mockHandlers.get(BrowserChannels.view)!(
			{ sender: window.webContents, senderFrame: window.webContents.mainFrame },
			{ targetId: tab.id, x: 300, y: 50, width: 700, height: 600, covered: false }
		);
		expect(answer.success).toBe(true);
		await flush();
	};

	await fillOrUnlock(tab, id);
	expect(tab.pendingFill).toMatchObject({ id, asked: false });
	expect(asked()).toEqual([]);

	await show();
	expect(asked()).toEqual([[BrowserChannels.passwordsLocked, tab.id]]);
	await show();
	expect(asked()).toHaveLength(1);
});
