import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = mkdtempSync(path.join(tmpdir(), 'kucedr-data-ipc-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));

import * as electron from 'electron';
import { DataIpc } from '../../../../src/main/ipc/data';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import { DataChannels } from '../../../../src/shared/ipc_channels_definitions';
import { apps, renderer, windows } from './renderer';

const DAY = 24 * 60 * 60 * 1000;
const old = 'aaaaaaaa-1111-4111-8111-111111111111';
const fresh = 'bbbbbbbb-1111-4111-8111-111111111111';
const listed = () => [
	{ id: old, title: 'Old', createdAtMs: Date.now() - 100 * DAY },
	{ id: fresh, title: 'New', createdAtMs: Date.now() - DAY },
];
const deleteSession = jest.fn(async () => undefined);
const save = jest.fn();
const ask = jest.fn();
const call = (channel: string, ...args: unknown[]): Promise<unknown> => renderer(electron)(channel, ...args);
const scope = { kind: 'sessions', sessionIds: [old] };
const target = path.join(root, 'out', 'export.json');

beforeEach(() => {
	jest.spyOn(console, 'error').mockImplementation(() => undefined);
	Object.assign(electron.dialog, { showSaveDialog: save, showMessageBox: ask });
	for (const id of [old, fresh]) {
		mkdirSync(path.join(root, 'sessions', id), { recursive: true });
		writeFileSync(path.join(root, 'sessions', id, 'messages.json'), JSON.stringify([{ role: 'user', content: id }]));
	}
	rmSync(path.join(root, 'out'), { recursive: true, force: true });
	rmSync(path.join(root, 'settings', 'retention.json'), { force: true });
	new DataIpc().register({ chats: { config: { workspace: resolveWorkspace('default') }, listSessions: listed, deleteSession } as never, windows, apps }, null as never);
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

it('deletes chats only when the user confirms the question, and never with Cancel preset', async () => {
	const { confirmationId } = (await call(DataChannels.previewPurge, scope)) as { confirmationId: string };
	ask.mockResolvedValueOnce({ response: 0 });
	await expect(call(DataChannels.purge, scope, confirmationId)).resolves.toBeUndefined();
	expect(deleteSession).not.toHaveBeenCalled();

	const options = ask.mock.calls[0].at(-1);
	expect([options.defaultId, options.cancelId, options.buttons[0]]).toEqual([0, 0, 'Cancel']);

	ask.mockResolvedValueOnce({ response: 1 });
	await expect(call(DataChannels.purge, scope, confirmationId)).resolves.toMatchObject({ scope });
	expect(deleteSession.mock.calls).toEqual([[old]]);
});

it('does not even ask without a confirmation number or with a scope it does not know', async () => {
	await expect(call(DataChannels.purge, scope, ' ')).rejects.toThrow('confirmation ID');
	await expect(call(DataChannels.purge, scope)).rejects.toThrow('confirmation ID');
	await expect(call(DataChannels.purge, { kind: 'everything' }, 'id')).rejects.toThrow();
	await expect(call(DataChannels.purge, { kind: 'sessions', sessionIds: ['../settings'] }, 'id')).rejects.toThrow();
	expect(ask).not.toHaveBeenCalled();
});

it('says when it is the data at the provider that goes', async () => {
	ask.mockResolvedValue({ response: 0 });
	await call(DataChannels.purge, { kind: 'rag', mode: 'remote_all_namespaces', indexName: 'work' }, 'id');
	await call(DataChannels.purge, { kind: 'memory' }, 'id');

	const [remote, local] = ask.mock.calls.map((args) => args.at(-1));
	expect(remote.message).not.toBe(local.message);
	expect(remote.buttons[1]).not.toBe(local.buttons[1]);
	expect(remote.detail).toContain('work');
});

it('writes an export only to the place the user picked', async () => {
	save.mockResolvedValueOnce({ canceled: true });
	await expect(call(DataChannels.export, scope, target)).resolves.toBeUndefined();
	await expect(call(DataChannels.exportAll, target)).rejects.toThrow();
	expect(existsSync(target)).toBe(false);

	save.mockResolvedValueOnce({ canceled: false, filePath: target });
	await call(DataChannels.export, scope);
	const files = JSON.parse(readFileSync(target, 'utf8')).files as { path: string }[];
	expect(files.map((file) => file.path)).toEqual([`sessions/${old}/messages.json`]);
});

it('keeps chats for as long as the user chose and removes older ones at once', async () => {
	await expect(call(DataChannels.getChatRetention)).resolves.toBe(0);
	await expect(call(DataChannels.setChatRetention, 3)).rejects.toThrow('Invalid');
	expect(deleteSession).not.toHaveBeenCalled();

	await expect(call(DataChannels.setChatRetention, 90)).resolves.toBe(90);
	expect(deleteSession.mock.calls).toEqual([[old]]);
	await expect(call(DataChannels.getChatRetention)).resolves.toBe(90);
});

it.each(['{"days":1}', '{"days":"90"}', 'not json'])('deletes no chat because of a damaged setting: %s', async (content) => {
	mkdirSync(path.join(root, 'settings'), { recursive: true });
	writeFileSync(path.join(root, 'settings', 'retention.json'), content);
	await expect(call(DataChannels.getChatRetention)).resolves.toBe(0);
});
