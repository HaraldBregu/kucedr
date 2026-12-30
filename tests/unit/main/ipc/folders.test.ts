import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { getPermissions, permissionsView, resetPermissions, setPermissions } from '../../../../src/main/agent/permissions';
import { resolvePermission } from '../../../../src/main/agent/permissions/resolve_permission';
import * as storing from '../../../../src/main/agent/permissions/store';
import { AgentIpc } from '../../../../src/main/ipc/agent';
import { WorkspacesIpc } from '../../../../src/main/ipc/workspaces';
import { boundWorkspaces } from '../../../../src/main/workspaces/bound';
import { createWorkspace } from '../../../../src/main/workspaces/create';
import { currentWorkspace } from '../../../../src/main/workspaces/current';
import { excludeFolders } from '../../../../src/main/workspaces/exclude';
import { excludedFolders } from '../../../../src/main/workspaces/excluded';
import { withinWorkspace } from '../../../../src/main/workspaces/within';
import * as writing from '../../../../src/main/workspaces/write';
import { AgentChannels, WorkspacesChannels } from '../../../../src/shared/ipc_channels_definitions';
import { DEFAULT_WORKSPACE } from '../../../../src/shared/workspaces_types';
import { apps, renderer, windows } from './renderer';

jest.mock('../../../../src/main/agent/knowledge/rag/worker?nodeWorker', () => jest.fn(), { virtual: true });

const before = process.env.KUCEDR_E2E_DATA_ROOT;
const { platform } = process;
const broadcastToWindows = jest.fn();
let call: ReturnType<typeof renderer>;
let base: string;
let shop: string;
let other: string;
const at = (...names: string[]): string => path.join(base, ...names);
const has = (...names: string[]): boolean => fs.existsSync(at(...names));
const reads = (...names: string[]): string =>
	withinWorkspace(shop, () => resolvePermission({ access: { read: [at(...names)] }, permissions: getPermissions(), interactive: true }).mode);
const block = (...names: string[]): void => {
	const rule = { root: at(...names), recursive: true };
	withinWorkspace(shop, () => {
		const { read, write, exec } = permissionsView(getPermissions());
		setPermissions({ read: { ...read, deny: [rule] }, write, exec: { ...exec, deny: [rule] } });
	});
};

beforeEach(() => {
	jest.spyOn(console, 'error').mockImplementation(() => undefined);
	base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-excluded-ipc-')));
	process.env.KUCEDR_E2E_DATA_ROOT = at('data');
	for (const file of ['shop/docs/private/a.txt', 'shop/docs/plan.md', 'shop/plain/b.txt', 'shop/drafts/secret/c.txt', 'other/docs/kept/d.txt', 'other/plain/e.txt', 'outside/f.txt']) {
		fs.mkdirSync(path.dirname(at(file)), { recursive: true });
		fs.writeFileSync(at(file), file);
	}
	shop = createWorkspace(at('shop'), ['docs/private']).id;
	other = createWorkspace(at('other'), ['docs/kept']).id;
	boundWorkspaces.set(1, shop);
	(ipcMain.handle as jest.Mock).mockReset();
	Object.assign(shell, { showItemInFolder: jest.fn() });
	call = renderer({ ipcMain, BrowserWindow });
	const agent = { get config() { return { location: currentWorkspace().files, workspace: currentWorkspace() }; } };
	new AgentIpc().register(
		{ logger: { info: jest.fn(), warn: jest.fn() } as never, agent: agent as never, bots: {} as never, chats: {} as never, windows, apps },
		{ sendTo: jest.fn(), broadcastToWindows } as never
	);
	new WorkspacesIpc().register({ chats: {} as never, bots: {} as never, windows, apps }, {} as never);
});
afterEach(() => {
	Object.defineProperty(process, 'platform', { value: platform });
	jest.restoreAllMocks();
	boundWorkspaces.clear();
	process.env.KUCEDR_E2E_DATA_ROOT = before;
	fs.rmSync(base, { recursive: true, force: true });
});

it.each([
	['renamed', () => call(AgentChannels.renameWorkspaceEntry, 'docs', 'papers'), ['shop', 'papers']],
	['moved', () => call(AgentChannels.moveWorkspaceEntry, 'docs', 'plain'), ['shop', 'plain', 'docs']],
])('keeps a folder excluded when the folder above it is %s in Files, and tells the windows', async (_how, change, now) => {
	fs.symlinkSync(at('outside'), at('shop', 'docs', 'link'), 'junction');
	excludeFolders(shop, ['docs/link', 'docs/private', 'drafts']);
	expect(reads('shop', 'docs', 'private', 'a.txt')).toBe('deny');
	await change();
	expect(excludedFolders(shop).sort()).toEqual([at(...now, 'link'), at(...now, 'private'), at('shop', 'drafts')].sort());
	expect(reads(...now, 'private', 'a.txt')).toBe('deny');
	expect(reads(...now, 'plan.md')).toBe('allow');
	expect(broadcastToWindows.mock.calls).toEqual([[WorkspacesChannels.changed]]);
});

it.each([
	['renamed', () => call(AgentChannels.renameWorkspaceEntry, 'drafts', 'old'), ['shop', 'old']],
	['moved', () => call(AgentChannels.moveWorkspaceEntry, 'drafts', 'plain'), ['shop', 'plain', 'drafts']],
])('keeps a place blocked when the folder above it is %s in Files, and the other rules as they were', async (_how, change, now) => {
	block('shop', 'drafts', 'secret');
	withinWorkspace(shop, () => {
		const { read, write, exec } = permissionsView(getPermissions());
		setPermissions({ read: { ...read, allow: [...read.allow, { root: at('outside'), recursive: true }] }, write: { ...write, deny: [{ root: at('shop', 'plain', 'b.txt'), recursive: false }] }, exec });
	});
	await change();
	const moved = { root: at(...now, 'secret'), recursive: true };
	const { read, write, exec } = withinWorkspace(shop, getPermissions);
	expect(read.deny).toContainEqual(moved);
	expect(exec.deny).toContainEqual(moved);
	expect(read.deny).not.toContainEqual({ root: at('shop', 'drafts', 'secret'), recursive: true });
	expect(read.allow).toContainEqual({ root: at('outside'), recursive: true });
	expect(write.deny).toContainEqual({ root: at('shop', 'plain', 'b.txt'), recursive: false });
	expect(reads(...now, 'secret', 'c.txt')).toBe('deny');
});

it('keeps a place blocked in Personal too', async () => {
	boundWorkspaces.set(1, DEFAULT_WORKSPACE);
	fs.mkdirSync(at('data', 'workspace', 'drafts', 'secret'), { recursive: true });
	const { read, write, exec } = permissionsView(getPermissions());
	setPermissions({ read: { ...read, deny: [{ root: at('data', 'workspace', 'drafts', 'secret'), recursive: true }] }, write, exec });
	try {
		await call(AgentChannels.renameWorkspaceEntry, 'drafts', 'old');
		expect(getPermissions().read.deny).toEqual([{ root: at('data', 'workspace', 'old', 'secret'), recursive: true }]);
	} finally {
		resetPermissions();
	}
});

it('leaves a folder where it is when the new name could not be excluded or blocked, or when that cannot be saved', async () => {
	block('shop', 'drafts', 'secret');
	await expect(call(AgentChannels.renameWorkspaceEntry, 'docs', 'docs [old]')).rejects.toThrow('cannot be excluded');
	await expect(call(AgentChannels.renameWorkspaceEntry, 'drafts', 'a{b}')).rejects.toThrow('blocked location');
	jest.spyOn(writing, 'writeWorkspaces').mockImplementationOnce(() => {
		throw new Error('The disk is full.');
	});
	await expect(call(AgentChannels.renameWorkspaceEntry, 'docs', 'papers')).rejects.toThrow('The disk is full.');
	expect(fs.readdirSync(at('shop')).sort()).toEqual(['docs', 'drafts', 'plain']);
	expect(excludedFolders(shop)).toEqual([at('shop', 'docs', 'private')]);
	expect(reads('shop', 'drafts', 'secret', 'c.txt')).toBe('deny');
	await expect(call(AgentChannels.renameWorkspaceEntry, 'plain', 'plain [old]')).resolves.toBe('plain [old]');
});

it('leaves an excluded folder excluded where it is when a place blocked beside it cannot be saved', async () => {
	block('shop', 'docs', 'plan.md');
	jest.spyOn(storing, 'storePermissions').mockImplementationOnce(() => {
		throw new Error('The disk is full.');
	});
	await expect(call(AgentChannels.renameWorkspaceEntry, 'docs', 'papers')).rejects.toThrow('The disk is full.');
	expect(fs.readdirSync(at('shop')).sort()).toEqual(['docs', 'drafts', 'plain']);
	expect(excludedFolders(shop)).toEqual([at('shop', 'docs', 'private')]);
	expect([reads('shop', 'docs', 'private', 'a.txt'), reads('shop', 'docs', 'plan.md')]).toEqual(['deny', 'deny']);
});

it('deletes no folder that holds an excluded one, and names it', async () => {
	await expect(call(AgentChannels.deleteWorkspaceDirectory, 'docs')).rejects.toThrow(path.join('docs', 'private'));
	expect(has('shop', 'docs', 'private', 'a.txt')).toBe(true);
	expect(has('shop', 'docs', 'plan.md')).toBe(true);
	await call(AgentChannels.deleteWorkspaceDirectory, 'plain');
	expect(has('shop', 'plain')).toBe(false);
	fs.rmSync(at('shop', 'docs', 'private'), { recursive: true });
	await call(AgentChannels.deleteWorkspaceDirectory, 'docs');
	expect(has('shop', 'docs')).toBe(false);
});

it('brings no excluded folder to another workspace, and replaces no folder that holds one there', async () => {
	for (const mode of ['copy', 'move'])
		await expect(call(AgentChannels.transferWorkspaceEntry, 'docs', other, mode, 'keep')).rejects.toThrow(path.join('docs', 'private'));
	expect(fs.readdirSync(at('other')).sort()).toEqual(['docs', 'plain']);
	expect(has('shop', 'docs', 'private', 'a.txt')).toBe(true);

	await call(AgentChannels.renameWorkspaceEntry, 'docs', 'papers');
	await call(AgentChannels.renameWorkspaceEntry, 'plain', 'docs');
	await expect(call(AgentChannels.transferWorkspaceEntry, 'docs', other, 'move', 'replace')).rejects.toThrow(path.join('docs', 'kept'));
	expect(has('other', 'docs', 'kept', 'd.txt')).toBe(true);
	expect(has('shop', 'docs', 'b.txt')).toBe(true);
	await expect(call(AgentChannels.transferWorkspaceEntry, 'docs', other, 'move', 'keep')).resolves.toBe('done');
	expect(has('other', 'docs copy', 'b.txt')).toBe(true);
});

it('packs no excluded folder into a file that agents could read', async () => {
	const into = (folder: string): void => void jest.mocked(dialog.showOpenDialog).mockResolvedValueOnce({ canceled: false, filePaths: [at(folder)] });
	await expect(call(AgentChannels.archiveWorkspaceEntry, 'docs', 'compress')).rejects.toThrow(path.join('docs', 'private'));
	into('other/plain');
	await expect(call(AgentChannels.archiveWorkspaceEntry, 'docs', 'export-choose')).rejects.toThrow(path.join('docs', 'private'));
	expect([fs.readdirSync(at('shop')), fs.readdirSync(at('other', 'plain'))].flat().filter((name) => name.endsWith('.zip'))).toEqual([]);
	into('outside');
	await expect(call(AgentChannels.archiveWorkspaceEntry, 'docs', 'export-choose')).resolves.toBe(at('outside', 'docs.zip'));
	await expect(call(AgentChannels.archiveWorkspaceEntry, 'plain', 'compress')).resolves.toBe('plain.zip');
});

it('only shows the folder of a chat or a workspace that macOS would start as an app', async () => {
	Object.defineProperty(process, 'platform', { value: 'darwin' });
	fs.mkdirSync(at('shop', 'Contents'));
	await call(AgentChannels.openFolder, randomUUID());
	await call(WorkspacesChannels.reveal, shop);
	expect(jest.mocked(shell.showItemInFolder).mock.calls).toEqual([[at('shop')], [at('shop')]]);
	expect(shell.openPath).not.toHaveBeenCalled();
});

it('takes a folder for the permissions by its whole name', async () => {
	fs.mkdirSync(at('Old '));
	await expect(call(AgentChannels.policyNormalizeDirectory, at('Old '))).resolves.toBe(at('Old '));
	await expect(call(AgentChannels.policyNormalizeDirectory, ` ${at('outside')} `)).resolves.toBe(at('outside'));
	const rule = { root: at('Old '), recursive: true };
	const { read, write, exec } = withinWorkspace(shop, () => permissionsView(getPermissions()));
	await call(AgentChannels.policySet, { read: { ...read, deny: [rule] }, write, exec });
	expect(withinWorkspace(shop, getPermissions).read.deny).toContainEqual(rule);
});
