import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

jest.mock('@anthropic-ai/sandbox-runtime', () => ({
	SandboxManager: {},
	VENDORED_SRT_WIN_EXE: '/vendor/srt-win.exe',
	getDefaultWritePaths: () => [],
	installWindowsSandboxAsync: jest.fn(),
	resolveSrtWin: jest.fn(),
}));

import { createSessionState, init } from '../../../../src/main/agent/session';
import { ExecSandbox } from '../../../../src/main/agent/sandbox';
import { protectedRoots } from '../../../../src/main/agent/permissions/protected';
import { pendingWorktrees } from '../../../../src/main/agent/session/session_pending_worktrees';
import { sessionWorktree } from '../../../../src/main/agent/session/session_worktree';
import { sessionFolder } from '../../../../src/main/folder';
import { treeWorkspace } from '../../../../src/main/git/place';
import { createWorkspace } from '../../../../src/main/workspaces/create';
import { currentWorkspace } from '../../../../src/main/workspaces/current';
import { workspaceScope } from '../../../../src/main/workspaces/scope';
import { withinWorkspace } from '../../../../src/main/workspaces/within';

const CHAT = '11111111-1111-4111-8111-111111111111';
const root = process.env.KUCEDR_E2E_DATA_ROOT;
let folder: string;
let shared: string;
let tree: string;
let id: string;

beforeEach(() => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-worktree-')));
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(folder, 'data');
	shared = path.join(folder, 'site', '.git');
	tree = path.join(folder, 'site-worktrees', 'idea');
	for (const name of [path.join(shared, 'hooks'), path.join(shared, 'worktrees', 'idea'), tree]) mkdirSync(name, { recursive: true });
	for (const name of ['config', 'worktrees/idea/commondir', 'worktrees/idea/gitdir']) writeFileSync(path.join(shared, name), '');
	writeFileSync(path.join(tree, '.git'), `gitdir: ${path.join(shared, 'worktrees', 'idea')}\n`);
	id = createWorkspace(path.join(folder, 'site')).id;
});

afterEach(() => {
	pendingWorktrees.clear();
	process.env.KUCEDR_E2E_DATA_ROOT = root;
	rmSync(folder, { recursive: true, force: true });
});

const start = (sessionId: string): void => {
	const workspace = currentWorkspace();
	init(createSessionState(), { location: workspace.files, workspace }, { task: 'chat', message: 'Hello', sessionId }, 'main');
};
const rules = async (): Promise<{ allowWrite: string[]; denyWrite: string[] }> =>
	(await (new ExecSandbox() as unknown as { configuration: () => Promise<{ config: { filesystem: { allowWrite: string[]; denyWrite: string[] } } }> }).configuration()).config.filesystem;

it('keeps the worktree of a chat with the chat, and only there', async () => {
	await withinWorkspace(id, async () => {
		pendingWorktrees.set(CHAT, { folder: tree, git: shared });
		start(CHAT);
		expect(pendingWorktrees.size).toBe(0);
		expect(JSON.parse(readFileSync(path.join(currentWorkspace().sessions, CHAT, 'info.json'), 'utf8')).worktree).toEqual({ folder: tree, git: shared });
		expect(sessionWorktree(currentWorkspace().sessions, CHAT)).toEqual({ folder: tree, git: shared });
		expect(sessionFolder(CHAT)).toBe(tree);
		const other = CHAT.replace(/^1/, '2');
		start(other);
		expect(treeWorkspace(other)).toBeUndefined();
		expect(sessionFolder(other)).toBe(path.join(folder, 'site'));
	});
});

it('opens the shared git folder to the commands of such a chat, but not what decides what git runs', async () => {
	await withinWorkspace(id, async () => {
		pendingWorktrees.set(CHAT, { folder: tree, git: shared });
		await workspaceScope.run(treeWorkspace(CHAT)!, async () => {
			expect(protectedRoots().writable).toEqual(expect.arrayContaining([tree, shared]));
			const { allowWrite, denyWrite } = await rules();
			expect(allowWrite).toEqual(expect.arrayContaining([tree, shared]));
			expect(denyWrite).toEqual(expect.arrayContaining([path.join(shared, 'hooks'), path.join(shared, 'config')]));
			const own = path.join(shared, 'worktrees', process.platform === 'darwin' ? '*' : 'idea');
			expect(denyWrite).toEqual(expect.arrayContaining([path.join(own, 'commondir'), path.join(own, 'gitdir')]));
		});
		expect(protectedRoots().writable).not.toContain(shared);
		expect((await rules()).allowWrite).not.toContain(tree);
	});
});
