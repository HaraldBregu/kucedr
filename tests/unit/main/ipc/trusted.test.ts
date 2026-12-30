import { BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import { ModelRenderer } from '../../../../src/main/ipc/core/model';
import { TrustedRenderer } from '../../../../src/main/ipc/core/trusted';
import { boundWorkspaces } from '../../../../src/main/workspaces/bound';
import { currentWorkspace } from '../../../../src/main/workspaces/current';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';
import { appPage } from './page';

const SHOP = '11111111-1111-4111-8111-111111111111';
const window = (id: number, destroyed = false) => ({ id, isDestroyed: () => destroyed, webContents: { id: id * 10, send: jest.fn() } });
const none = { has: () => false } as never;

afterEach(() => boundWorkspaces.clear());

it('tells only the open windows of the app, each about its own workspace', () => {
	writeWorkspaces([{ id: SHOP, name: 'Shop', folder: process.cwd() }]);
	const [own, shop, lost, closed, foreign] = [window(1), window(2), window(3), window(4, true), window(5)];
	jest.mocked(BrowserWindow.getAllWindows).mockReturnValue([own, shop, lost, closed, foreign] as never);
	boundWorkspaces.set(20, SHOP);
	boundWorkspaces.set(30, 'gone');
	const trusted = new TrustedRenderer({ has: (id: number) => id !== 5 } as never, none);

	trusted.broadcastScoped('changed', () => currentWorkspace().id);
	expect([own, shop, lost, closed, foreign].map(({ webContents }) => webContents.send.mock.calls)).toEqual([[['changed', 'default']], [['changed', SHOP]], [], [], []]);

	trusted.broadcast('all', 1);
	expect([own, shop, lost, closed, foreign].map(({ webContents }) => webContents.send.mock.calls.filter(([channel]) => channel === 'all').length)).toEqual([1, 1, 1, 0, 0]);
});

it('lets an app view use the models, but no page embedded in it', () => {
	const mainFrame = { ...appPage };
	const model = new ModelRenderer(none, { has: () => true } as never);
	const event = (senderFrame: unknown) => ({ sender: { mainFrame }, senderFrame }) as unknown as IpcMainInvokeEvent;

	expect(() => model.assert(event(mainFrame))).not.toThrow();
	for (const frame of [{ ...appPage }, null]) expect(() => model.assert(event(frame))).toThrow('restricted to the main frame');
});
