import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const data = mkdtempSync(path.join(tmpdir(), 'kucedr-plugins-ipc-'));
process.env.KUCEDR_E2E_DATA_ROOT = data;
const mockRm = jest.fn();
jest.mock('node:fs', () => ({
	...jest.requireActual<object>('node:fs'),
	watch: () => {
		throw new Error('This folder cannot be watched.');
	},
}));
jest.mock('node:fs/promises', () => ({ ...jest.requireActual<object>('node:fs/promises'), rm: (...args: unknown[]) => mockRm(...args) }));
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));

import * as electron from 'electron';
import type { EventBus } from '../../../../src/main/event_bus';
import { PluginsIpc } from '../../../../src/main/ipc/plugins';
import { pluginsStore } from '../../../../src/main/plugins/plugins_store';
import { AppChannels, PluginsChannels } from '../../../../src/shared/ipc_channels_definitions';
import { apps, renderer, windows } from './renderer';

afterAll(() => rmSync(data, { recursive: true, force: true }));

it('tells the window that a plugin is off when it could not be deleted, and deletes it on the next try', async () => {
	const { rm } = jest.requireActual<typeof import('node:fs/promises')>('node:fs/promises');
	const folder = path.join(data, 'plugins', 'acme');
	mkdirSync(folder, { recursive: true });
	writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify({ schemaVersion: 5, id: 'acme', title: 'Acme', version: '1.0.0', description: 'Acme', author: 'Someone' }));
	pluginsStore.set('enabled', ['acme']);
	const call = renderer(electron);
	const bus = { on: jest.fn(), emit: jest.fn(), broadcast: jest.fn() };
	new PluginsIpc().register({ windows, apps }, bus as unknown as EventBus);
	const listed = async (): Promise<unknown> =>
		((await call(PluginsChannels.list)) as { id: string; enabled: boolean }[]).find(({ id }) => id === 'acme')?.enabled;
	expect(await listed()).toBe(true);
	mockRm.mockRejectedValueOnce(new Error('EBUSY')).mockImplementation(rm);

	await expect(call(PluginsChannels.remove, 'acme')).rejects.toThrow('EBUSY');

	expect(bus.emit).toHaveBeenCalledWith('plugins:changed', {});
	expect(bus.broadcast).toHaveBeenCalledWith(AppChannels.modelsChanged);
	expect(await listed()).toBe(false);
	await call(PluginsChannels.remove, 'acme');
	expect(existsSync(folder)).toBe(false);
	expect(await listed()).toBeUndefined();
});
