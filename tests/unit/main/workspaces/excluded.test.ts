import { existsSync, mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getPermissions, setPermissions } from '../../../../src/main/agent/agent_store';
import { permissionsView, resetPermissions } from '../../../../src/main/agent/permissions';
import { resolvePermission } from '../../../../src/main/agent/permissions/resolve_permission';
import { addFilesystemPrompt } from '../../../../src/main/agent/system/system_add_filesystem_prompt';
import { execTool } from '../../../../src/main/agent/tools/core/bash';
import { readTool } from '../../../../src/main/agent/tools/core/read';
import { writeTool } from '../../../../src/main/agent/tools/core/write';
import type { Tool } from '../../../../src/main/agent/types';
import { checkFolder } from '../../../../src/main/bots/folder';
import { readWorkspaceTree } from '../../../../src/main/ipc/tree';
import { walk } from '../../../../src/main/tasks/tasks_walk';
import { createWorkspace } from '../../../../src/main/workspaces/create';
import { currentWorkspace } from '../../../../src/main/workspaces/current';
import { excludeFolders } from '../../../../src/main/workspaces/exclude';
import { excludedFolders } from '../../../../src/main/workspaces/excluded';
import { listWorkspaces } from '../../../../src/main/workspaces/list';
import { withinWorkspace } from '../../../../src/main/workspaces/within';

const bashTool = execTool({} as never);
const root = process.env.KUCEDR_E2E_DATA_ROOT;
let folder: string;
let shop: string;
const at = (...names: string[]): string => path.join(shop, ...names);

beforeEach(() => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-excluded-')));
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(folder, 'data');
	shop = path.join(folder, 'shop');
	for (const name of ['private/deep', 'private-notes', 'docs/old', 'docs/new']) mkdirSync(at(name), { recursive: true });
	for (const name of ['private/a.txt', 'private/deep/b.txt', 'private-notes/c.txt', 'docs/old/d.txt', 'docs/new/e.txt']) writeFileSync(at(name), name);
});

afterEach(() => {
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(folder, { recursive: true, force: true });
});

const paths = (entries: Awaited<ReturnType<typeof readWorkspaceTree>>): string[] => entries.flatMap((entry) => [entry.path, ...paths(entry.children ?? [])]);
const mode = (tool: Tool, input: Record<string, unknown>, interactive = true): string =>
	resolvePermission({ access: tool.access!(input), permissions: getPermissions(), interactive }).mode;

it('keeps the folders left out when a workspace is made, relative to it, without doubles or folders inside another', () => {
	const { id } = createWorkspace(shop, [at('private'), 'private/deep', './private/', 'docs/old']);
	expect(listWorkspaces().find((entry) => entry.id === id)!.excluded).toEqual(['docs/old', 'private']);
	expect(excludedFolders(id)).toEqual([at('docs', 'old'), at('private')]);
	excludeFolders(id, ['docs/new']);
	expect(excludedFolders(id)).toEqual([at('docs', 'new')]);
	excludeFolders(id, []);
	expect(listWorkspaces().find((entry) => entry.id === id)).not.toHaveProperty('excluded');
	expect(excludedFolders('default')).toEqual([]);
});

it.each([
	['the workspace itself', () => ['.']],
	['a folder outside', () => [folder]],
	['a way out of it', () => ['docs/../../other']],
	...(process.platform === 'win32' ? [] : [['a name the sandbox reads as a pattern', () => ['pri*']] as [string, () => string[]]]),
	['more than a hundred', () => Array.from({ length: 101 }, (_, index) => `f${index}`)],
])('refuses %s and leaves the workspaces as they were', (_name, excluded) => {
	expect(() => createWorkspace(shop, excluded())).toThrow();
	expect(listWorkspaces()).toHaveLength(1);
	const { id } = createWorkspace(shop, ['private']);
	expect(() => excludeFolders(id, excluded())).toThrow();
	expect(excludedFolders(id)).toEqual([at('private')]);
	expect(() => excludeFolders('default', ['private'])).toThrow();
});

it('takes a folder picked through a link to the workspace', () => {
	symlinkSync(shop, path.join(folder, 'link'), 'junction');
	const { id } = createWorkspace(shop, [path.join(folder, 'link', 'private')]);
	expect(excludedFolders(id)).toEqual([at('private')]);
});

it('shows Files everything but the excluded folders', async () => {
	const { id } = createWorkspace(shop, ['private', 'docs/old']);
	const tree = await readWorkspaceTree(shop, excludedFolders(id));
	expect(paths(tree)).toEqual(['docs', path.join('docs', 'new'), path.join('docs', 'new', 'e.txt'), 'private-notes', path.join('private-notes', 'c.txt')]);
});

it('leaves out the folder an excluded link leads to, in Files and in the copy a task proposes changes in', async () => {
	symlinkSync(at('private'), at('way'), 'junction');
	symlinkSync(shop, path.join(folder, 'link'), 'junction');
	const { id } = createWorkspace(shop, ['way']);
	expect(excludedFolders(id)).toEqual([at('private')]);
	expect(paths(await readWorkspaceTree(shop, excludedFolders(id)))).not.toContain('private');
	for (const root of [shop, path.join(folder, 'link')]) {
		const copied = [...(await walk(root, excludedFolders(id))).keys()];
		expect(copied).toContain(path.join('private-notes', 'c.txt'));
		expect(copied).not.toContain(path.join('private', 'a.txt'));
	}
});

(existsSync(__filename.toUpperCase()) ? it : it.skip)('leaves an excluded folder out after its letter case changed on disk', async () => {
	const { id } = createWorkspace(shop, ['private']);
	renameSync(at('private'), at('Private'));
	expect(excludedFolders(id)).toEqual([at('Private')]);
	expect(paths(await readWorkspaceTree(shop, excludedFolders(id)))).not.toContain('Private');
	expect([...(await walk(shop, excludedFolders(id))).keys()]).not.toContain(path.join('Private', 'a.txt'));
});

it('refuses the agent every way into an excluded folder and leaves the rest open', () => {
	const { id } = createWorkspace(shop, ['private']);
	withinWorkspace(id, () => {
		for (const interactive of [true, false]) {
			expect(mode(readTool, { path: 'private/a.txt' }, interactive)).toBe('deny');
			expect(mode(readTool, { path: at('private', 'deep', 'b.txt') }, interactive)).toBe('deny');
			expect(mode(readTool, { path: 'docs/../private/a.txt' }, interactive)).toBe('deny');
			expect(mode(writeTool, { path: 'private/new/file.txt', content: '' }, interactive)).toBe('deny');
			expect(mode(bashTool, { command: 'ls', workdir: 'private' }, interactive)).toBe('deny');
			expect(mode(bashTool, { command: 'ls', readRoots: ['private'] }, interactive)).toBe('deny');
			expect(mode(bashTool, { command: 'ls', workdir: 'private', elevated: true }, interactive)).toBe('deny');
			expect(mode(readTool, { path: 'private-notes/c.txt' }, interactive)).toBe('allow');
			expect(mode(writeTool, { path: 'docs/new/e.txt', content: '' }, interactive)).toBe('allow');
		}
	});
	symlinkSync(at('private'), at('docs', 'way'), 'junction');
	withinWorkspace(id, () => expect(mode(readTool, { path: 'docs/way/a.txt' })).toBe('deny'));
	excludeFolders(id, []);
	withinWorkspace(id, () => expect(mode(readTool, { path: 'private/a.txt' })).toBe('allow'));
});

it('keeps an excluded folder closed when the permissions are saved or reset, and out of the lists the user edits', () => {
	const { id } = createWorkspace(shop, ['private']);
	withinWorkspace(id, () => {
		const view = permissionsView(getPermissions());
		expect(view.protected.read).toContain(at('private'));
		expect(view.read.deny).toEqual([]);
		setPermissions({ read: view.read, write: view.write, exec: view.exec });
		expect(mode(readTool, { path: 'private/a.txt' })).toBe('deny');
		resetPermissions();
		expect(mode(readTool, { path: 'private/a.txt' })).toBe('deny');
	});
	excludeFolders(id, []);
	withinWorkspace(id, () => expect(mode(readTool, { path: 'private/a.txt' })).toBe('allow'));
});

it.each(['private', 'way'])('keeps a place the user blocked when %s, excluded over it, is let in again', (excluded) => {
	symlinkSync(at('private'), at('way'), 'junction');
	const { id } = createWorkspace(shop);
	const blocked = { root: at('private'), recursive: true };
	withinWorkspace(id, () => {
		const { read, write, exec } = getPermissions();
		setPermissions({ read: { ...read, deny: [blocked] }, write, exec });
	});
	excludeFolders(id, [excluded]);
	withinWorkspace(id, () => {
		const { read, write, exec } = permissionsView(getPermissions());
		expect(read.deny).toEqual([]);
		setPermissions({ read, write, exec });
	});
	excludeFolders(id, []);
	withinWorkspace(id, () => expect(mode(readTool, { path: 'private/a.txt' })).toBe('deny'));
});

it('names the excluded folders to the agent and leaves them out of the listing', async () => {
	const { id } = createWorkspace(shop, ['private']);
	const prompt = await withinWorkspace(id, () => addFilesystemPrompt({ location: shop, workspace: currentWorkspace() } as never, ''));
	expect(prompt).toContain(`The user excluded these folders from this workspace: ${JSON.stringify([at('private')])}.`);
	const listing = prompt.slice(prompt.indexOf('\n<root_listing>'));
	expect(listing).toContain('"private-notes/"');
	expect(listing).not.toContain('"private/"');
});

it('gives no bot a folder in an excluded one', () => {
	const { id } = createWorkspace(shop, ['private']);
	withinWorkspace(id, () => {
		expect(() => checkFolder(at('private'))).toThrow();
		expect(() => checkFolder(at('private', 'deep'))).toThrow();
		expect(() => checkFolder(at('docs'))).not.toThrow();
	});
});
