import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app, webContents } from 'electron';
import { paneShown } from '../../../../src/main/agent/tools/web/browser/pane';
import { getLastWorkspace } from '../../../../src/main/settings_store';
import { bindWorkspace } from '../../../../src/main/workspaces/bind';
import { boundWorkspaces } from '../../../../src/main/workspaces/bound';
import { sweepPartitions } from '../../../../src/main/workspaces/sweep';
import { sendToWorkspace } from '../../../../src/main/workspaces/send';
import { switchWorkspace } from '../../../../src/main/workspaces/switch';
import { transientContents } from '../../../../src/main/workspaces/transient';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';
import { WorkspacesChannels } from '../../../../src/shared/ipc_channels_definitions';

jest.mock('../../../../src/main/workspaces/open', () => ({ openWorkspace: jest.fn() }));

const SHOP = '11111111-1111-4111-8111-111111111111';
const root = process.env.KUCEDR_E2E_DATA_ROOT;
let folder: string;

const page = (id: number) => {
	const closed: (() => void)[] = [];
	return { id, once: (_name: string, listener: () => void) => void closed.push(listener), send: jest.fn(), close: () => closed.forEach((listener) => listener()) };
};

beforeEach(() => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-switch-')));
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(folder, 'data');
	mkdirSync(path.join(folder, 'shop'));
	writeWorkspaces([{ id: SHOP, name: 'Shop', folder: path.join(folder, 'shop') }]);
});

afterEach(() => {
	boundWorkspaces.clear();
	transientContents.clear();
	paneShown.clear();
	jest.restoreAllMocks();
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(folder, { recursive: true, force: true });
});

it('hides the browser page of the workspace a window leaves', () => {
	const window = page(1);
	const setVisible = jest.fn();
	paneShown.set(window as never, { workspace: { id: 'default' }, view: { setVisible } } as never);
	switchWorkspace(window as never, 'default');
	expect(setVisible).not.toHaveBeenCalled();
	switchWorkspace(window as never, SHOP);
	expect(setVisible).toHaveBeenCalledWith(false);
	expect(paneShown.has(window as never)).toBe(false);
	expect(boundWorkspaces.get(1)).toBe(SHOP);
	expect(window.send).toHaveBeenLastCalledWith(WorkspacesChannels.changed);
});

it('leaves a window where it is when the workspace does not exist', () => {
	const window = page(1);
	switchWorkspace(window as never, SHOP);
	expect(() => switchWorkspace(window as never, '22222222-2222-4222-8222-222222222222')).toThrow();
	expect(boundWorkspaces.get(1)).toBe(SHOP);
	window.close();
	expect(boundWorkspaces.has(1)).toBe(false);
});

it('tells what changed in a workspace only to the windows that show it', () => {
	const [personal, shop, closed] = [1, 2, 3].map((id) => ({ ...page(id), isDestroyed: () => id === 3 }));
	jest.mocked(webContents.getAllWebContents).mockReturnValue([personal, shop, closed] as never);
	switchWorkspace(shop as never, SHOP);
	for (const window of [personal, shop, closed]) window.send.mockClear();
	sendToWorkspace(SHOP, 'changed', 1);
	expect(shop.send.mock.calls).toEqual([['changed', 1]]);
	expect(personal.send).not.toHaveBeenCalled();
	sendToWorkspace('default', 'changed', 2);
	expect(personal.send.mock.calls).toEqual([['changed', 2]]);
	expect(shop.send).toHaveBeenCalledTimes(1);
	expect(closed.send).not.toHaveBeenCalled();
});

it('opens the next window in the workspace used last, but for a window that shows one only for a moment', () => {
	bindWorkspace(page(1) as never, SHOP);
	expect(getLastWorkspace()).toBe(SHOP);
	transientContents.add(2);
	bindWorkspace(page(2) as never, 'default');
	expect(getLastWorkspace()).toBe(SHOP);
	bindWorkspace(page(3) as never, 'default');
	expect(getLastWorkspace()).toBe('default');
});

it('deletes at the next start the browser data of the workspaces that were deleted, and no other', async () => {
	jest.spyOn(app, 'getPath').mockReturnValue(folder);
	for (const name of ['gone', 'kept']) mkdirSync(path.join(folder, 'Partitions', name), { recursive: true });
	writeFileSync(path.join(folder, 'Partitions', 'gone', 'kucedr-removed'), '');
	await sweepPartitions();
	expect(existsSync(path.join(folder, 'Partitions', 'gone'))).toBe(false);
	expect(existsSync(path.join(folder, 'Partitions', 'kept'))).toBe(true);
	rmSync(path.join(folder, 'Partitions'), { recursive: true });
	await expect(sweepPartitions()).resolves.toBeUndefined();
});
