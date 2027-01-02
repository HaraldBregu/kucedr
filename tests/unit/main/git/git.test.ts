import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ensureSession } from '../../../../src/main/agent/session/session_ensure_session';
import { createSessionState } from '../../../../src/main/agent/session/session_module_state';
import { pendingBots } from '../../../../src/main/agent/session/session_pending_bots';
import { pendingWorktrees } from '../../../../src/main/agent/session/session_pending_worktrees';
import { botStore } from '../../../../src/main/bots/store';
import { treeWorkspace } from '../../../../src/main/git/place';
import { pullRequest } from '../../../../src/main/git/pull';
import { keptTrees } from '../../../../src/main/git/kept';
import { restoreTrees } from '../../../../src/main/git/restore';
import { startTree } from '../../../../src/main/git/start';
import { gitState } from '../../../../src/main/git/state';
import { switchBranch } from '../../../../src/main/git/switch';
import { branchTree } from '../../../../src/main/git/tree';
import { runFolders } from '../../../../src/main/git/work';
import { createWorkspace } from '../../../../src/main/workspaces/create';
import { currentWorkspace } from '../../../../src/main/workspaces/current';
import { excludeFolders } from '../../../../src/main/workspaces/exclude';
import { setSealed } from '../../../../src/main/workspaces/seal';
import { withinWorkspace } from '../../../../src/main/workspaces/within';

const CHAT = '11111111-1111-4111-8111-111111111111';
const EVENTS = ['pre-commit', 'post-checkout', 'reference-transaction', 'post-index-change'];
const environment = { ...process.env };
let folder: string;
let site: string;

const at = (...names: string[]): string => path.join(site, ...names);
const git = (...args: string[]): string => execFileSync('git', ['-C', site, ...args], { encoding: 'utf8', env: process.env, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const write = (name: string, text: string): void => {
	mkdirSync(path.dirname(at(name)), { recursive: true });
	writeFileSync(at(name), text);
};
const commit = (message: string): void => {
	git('add', '-A');
	git('commit', '-qm', message);
};
const branch = (): string => git('branch', '--show-current');
const hook = (name: string): void => {
	mkdirSync(at('.git', 'hooks'), { recursive: true });
	writeFileSync(at('.git', 'hooks', name), `#!/bin/sh\ntouch "${path.join(folder, 'ran')}"\n`);
	chmodSync(at('.git', 'hooks', name), 0o755);
};

beforeEach(() => {
	folder = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'kucedr-git-')));
	Object.assign(process.env, {
		KUCEDR_E2E_DATA_ROOT: path.join(folder, 'data'),
		GIT_CONFIG_GLOBAL: path.join(folder, 'gitconfig'),
		GIT_CONFIG_NOSYSTEM: '1',
		LC_ALL: 'C',
		GIT_AUTHOR_NAME: 'Ada',
		GIT_AUTHOR_EMAIL: 'ada@example.com',
		GIT_COMMITTER_NAME: 'Ada',
		GIT_COMMITTER_EMAIL: 'ada@example.com',
	});
	writeFileSync(path.join(folder, 'gitconfig'), '');
	site = path.join(folder, 'site');
	mkdirSync(site);
	git('init', '-q', '-b', 'main');
	write('page.txt', 'one');
	write('docs/plan.txt', 'plan');
	commit('First page');
});

afterEach(() => {
	runFolders.clear();
	pendingWorktrees.clear();
	pendingBots.clear();
	for (const name of Object.keys(process.env)) if (!(name in environment)) delete process.env[name];
	Object.assign(process.env, environment);
	rmSync(folder, { recursive: true, force: true });
});

describe('what a folder in a repository shows', () => {
	it('is its branch, last commit and changed files, also from a folder below', async () => {
		git('branch', 'idea');
		git('mv', 'docs/plan.txt', 'docs/new plan.txt');
		write('page.txt', 'two');
		write('a b.txt', 'new');
		const state = (await gitState(at('docs')))!;
		expect(state).toMatchObject({ name: 'site', branch: 'main', ahead: 0, behind: 0, changed: 3, commit: { id: git('rev-parse', '--short', 'HEAD'), title: 'First page' } });
		expect(state.files).toEqual([
			{ path: 'docs/new plan.txt', from: 'docs/plan.txt', staged: true },
			{ path: 'page.txt', staged: false },
			{ path: 'a b.txt', staged: false },
		]);
		expect(state.branches.map(({ name }) => name).sort()).toEqual(['idea', 'main']);
		expect(state.worktrees).toEqual([{ folder: site, branch: 'main', current: true }]);
		expect(state).not.toHaveProperty('upstream');
	});

	it('counts what is to push and to pull, and lists the branches only the remote has', async () => {
		const origin = path.join(folder, 'origin');
		git('branch', 'theirs');
		execFileSync('git', ['clone', '-q', '--bare', site, origin], { stdio: 'ignore' });
		git('branch', '-D', 'theirs');
		git('remote', 'add', 'origin', origin);
		git('fetch', '-q', 'origin');
		write('page.txt', 'pushed');
		commit('Pushed');
		git('push', '-q', '-u', 'origin', 'main');
		git('reset', '-q', '--hard', 'HEAD~1');
		write('page.txt', 'mine');
		commit('Mine');
		await expect(gitState(site)).resolves.toMatchObject({
			upstream: 'origin/main',
			ahead: 1,
			behind: 1,
			unpushed: [{ id: git('rev-parse', '--short', 'HEAD'), title: 'Mine' }],
			unpulled: [{ id: git('rev-parse', '--short', '@{upstream}'), title: 'Pushed' }],
			changed: 0,
			branches: [{ name: 'main' }, { name: 'theirs', remote: 'origin' }],
		});
	});

	it('counts on a branch that was never pushed the commits no remote has, the newest first', async () => {
		git('switch', '-qc', 'idea');
		write('page.txt', 'two\n');
		commit('Second page');
		await expect(gitState(site)).resolves.toMatchObject({ ahead: 0, behind: 0, unpushed: [], unpulled: [] });

		const origin = path.join(folder, 'origin.git');
		git('clone', '-q', '--bare', site, origin);
		git('remote', 'add', 'origin', origin);
		git('fetch', '-q', 'origin');
		write('page.txt', 'three\n');
		commit('Third page');
		write('page.txt', 'four\n');
		commit('Fourth page');
		const state = await gitState(site);
		expect(state).toMatchObject({ branch: 'idea', ahead: 2, behind: 0, unpulled: [] });
		expect(state?.upstream).toBeUndefined();
		expect(state?.unpushed.map((item) => item.title)).toEqual(['Fourth page', 'Third page']);

		git('checkout', '-q', '--detach');
		await expect(gitState(site)).resolves.toMatchObject({ ahead: 0, unpushed: [] });
	});

	it('has no branch on a bare commit, and no commit in a new repository', async () => {
		git('checkout', '-q', '--detach');
		expect(await gitState(site)).not.toHaveProperty('branch');
		rmSync(at('.git'), { recursive: true });
		git('init', '-q', '-b', 'main');
		const state = await gitState(site);
		expect(state).toMatchObject({ branch: 'main', changed: 2, branches: [] });
		expect(state).not.toHaveProperty('commit');
	});

	it('is nothing outside a repository, or in one that holds the whole home folder', async () => {
		await expect(gitState(folder)).resolves.toBeUndefined();
		const home = jest.spyOn(os, 'homedir').mockReturnValue(at('docs'));
		await expect(gitState(site)).resolves.toBeUndefined();
		home.mockRestore();
	});
});

describe('switching a folder to a branch', () => {
	it('takes changes along that are not committed', async () => {
		git('branch', 'idea');
		write('page.txt', 'not committed');
		await switchBranch(at('docs'), 'idea', []);
		expect(branch()).toBe('idea');
		expect(readFileSync(at('page.txt'), 'utf8')).toBe('not committed');
	});

	it('refuses when they would be overwritten, and leaves them as they are', async () => {
		git('switch', '-qc', 'idea');
		write('page.txt', 'idea');
		commit('Idea');
		git('switch', '-q', 'main');
		write('page.txt', 'not committed');
		await expect(switchBranch(site, 'idea', [])).rejects.toThrow(/overwritten/);
		expect(branch()).toBe('main');
		expect(readFileSync(at('page.txt'), 'utf8')).toBe('not committed');
	});

	it('makes a branch for a new name, and one that follows the remote for a name only that has', async () => {
		const origin = path.join(folder, 'origin');
		git('branch', 'theirs');
		execFileSync('git', ['clone', '-q', '--bare', site, origin], { stdio: 'ignore' });
		git('branch', '-D', 'theirs');
		git('remote', 'add', 'origin', origin);
		git('fetch', '-q', 'origin');
		const start = git('rev-parse', 'HEAD');
		await switchBranch(site, 'feature/new', []);
		expect([branch(), git('rev-parse', 'HEAD')]).toEqual(['feature/new', start]);
		expect(() => git('rev-parse', '--abbrev-ref', '@{upstream}')).toThrow();
		await switchBranch(site, 'theirs', []);
		expect([branch(), git('rev-parse', '--abbrev-ref', '@{upstream}')]).toEqual(['theirs', 'origin/theirs']);
	});

	it.each(['-f', '--detach', 'HEAD', 'a..b', 'a b', '', '@{-1}'])('refuses the name "%s"', async (name) => {
		await expect(switchBranch(site, name, [])).rejects.toThrow();
		expect([branch(), git('branch', '--format=%(refname:short)')]).toEqual(['main', 'main']);
	});

	it('waits while a run or a terminal works in that checkout, and only in that one', async () => {
		git('branch', 'idea');
		runFolders.set('run', at('docs'));
		await expect(switchBranch(site, 'idea', [])).rejects.toThrow('is working in this folder');
		runFolders.set('run', folder);
		await expect(switchBranch(site, 'idea', [site])).rejects.toThrow('is working in this folder');
		expect(branch()).toBe('main');
		const { folder: tree } = await branchTree(site, 'other');
		await switchBranch(site, 'idea', [tree]);
		expect(branch()).toBe('idea');
	});

	it('runs nothing the repository names: no hook, no file monitor and no filter', async () => {
		hook('post-checkout');
		git('config', 'core.fsmonitor', at('.git', 'hooks', 'post-checkout'));
		await gitState(site);
		await switchBranch(site, 'idea', []);
		expect(branch()).toBe('idea');
		git('config', 'filter.lock.smudge', at('.git', 'hooks', 'post-checkout'));
		git('config', 'filter.lock.clean', at('.git', 'hooks', 'post-checkout'));
		write('.gitattributes', '*.txt filter=lock');
		write('page.txt', 'two');
		await gitState(site);
		await expect(switchBranch(site, 'main', [])).rejects.toThrow('filters');
		await expect(branchTree(site, 'next')).rejects.toThrow('filters');
		expect(branch()).toBe('idea');
		expect(existsSync(path.join(folder, 'ran'))).toBe(false);
	});

	it('runs no hook that its config names, in the checkout or in a new worktree', async () => {
		git('branch', 'idea');
		for (const event of EVENTS) {
			git('config', `hook.own-${event}.event`, event);
			git('config', `hook.own-${event}.command`, `touch "${path.join(folder, 'ran')}"`);
		}
		await gitState(site);
		await switchBranch(site, 'idea', []);
		await branchTree(site, 'next');
		expect(branch()).toBe('idea');
		expect(existsSync(path.join(folder, 'ran'))).toBe(false);
	});

	it('is refused when its config loads another one only on some branch, whose hooks would run', async () => {
		git('branch', 'idea');
		git('config', 'includeIf.onbranch:idea.path', path.join(folder, 'more'));
		for (const event of EVENTS) {
			git('config', '--file', path.join(folder, 'more'), `hook.own-${event}.event`, event);
			git('config', '--file', path.join(folder, 'more'), `hook.own-${event}.command`, `touch "${path.join(folder, 'ran')}"`);
		}
		await expect(branchTree(site, 'idea')).rejects.toThrow('condition');
		await expect(switchBranch(site, 'idea', [])).rejects.toThrow('condition');
		expect(branch()).toBe('main');
		expect(existsSync(path.join(folder, 'ran'))).toBe(false);
	});

	it('takes no notice of such a condition in the settings of the user', async () => {
		git('branch', 'idea');
		writeFileSync(path.join(folder, 'gitconfig'), `[includeIf "gitdir:${folder}/"]\n\tpath = ${path.join(folder, 'more')}\n`);
		writeFileSync(path.join(folder, 'more'), '[user]\n\tname = Grace\n');
		await switchBranch(site, 'idea', []);
		expect(branch()).toBe('idea');
	});
});

describe('the worktree of a branch', () => {
	it('is made next to the main checkout, at the same place in it, and used again', async () => {
		git('branch', 'fix/login');
		hook('post-checkout');
		const made = await branchTree(at('docs'), 'fix/login');
		expect(made).toEqual({ folder: path.join(folder, 'site-worktrees', 'fix-login', 'docs'), git: at('.git') });
		expect(readFileSync(path.join(made.folder, 'plan.txt'), 'utf8')).toBe('plan');
		expect(branch()).toBe('main');
		expect(existsSync(path.join(folder, 'ran'))).toBe(false);
		await expect(branchTree(site, 'fix/login')).resolves.toEqual({ ...made, folder: path.dirname(made.folder) });
		await expect(branchTree(made.folder, 'main')).resolves.toEqual({ folder: at('docs'), git: at('.git') });
	});

	it('gets a new branch for a new name and never writes into a folder that is there', async () => {
		const taken = path.join(folder, 'site-worktrees', 'idea');
		mkdirSync(taken, { recursive: true });
		writeFileSync(path.join(taken, 'mine.txt'), 'mine');
		const { folder: tree } = await branchTree(site, 'idea');
		expect(tree).toBe(`${taken}-2`);
		expect(readFileSync(path.join(taken, 'mine.txt'), 'utf8')).toBe('mine');
		expect((await gitState(tree))!).toMatchObject({ name: 'site', branch: 'idea', worktrees: [{ branch: 'main', current: false }, { branch: 'idea', current: true }] });
	});

	it('is refused where the repository has a folder the workspace excludes', async () => {
		const { id } = createWorkspace(site, ['docs']);
		await withinWorkspace(id, async () => {
			await expect(branchTree(site, 'idea')).rejects.toThrow('excludes');
		});
		expect(existsSync(path.join(folder, 'site-worktrees'))).toBe(false);
	});

	it('is refused inside the folder of another workspace', async () => {
		mkdirSync(path.join(folder, 'site-worktrees'));
		createWorkspace(path.join(folder, 'site-worktrees'));
		await expect(branchTree(site, 'idea')).rejects.toThrow();
		expect(git('branch', '--format=%(refname:short)')).toBe('main');
	});

	it('needs a first commit and a repository', async () => {
		await expect(branchTree(folder, 'idea')).rejects.toThrow('repository');
		rmSync(at('.git'), { recursive: true });
		git('init', '-q', '-b', 'main');
		await expect(branchTree(site, 'idea')).rejects.toThrow('commit');
	});
});

describe('a chat in a worktree', () => {
	it('works in it in place of the workspace files, with the bot it was asked from, and says when it is gone', async () => {
		const { id } = createWorkspace(site);
		botStore().set('bots', [{ id: 'ada', name: 'Ada', description: '', avatar: { from: '#000', to: '#fff', angle: 0, shadow: 'none' }, workspace: id, createdAt: '' }]);
		await withinWorkspace(id, async () => {
			expect(treeWorkspace(CHAT)).toBeUndefined();
			pendingBots.set(CHAT, 'ada');
			const { sessionId, botId } = await startTree(CHAT, ' idea ');
			expect(botId).toBe('ada');
			expect(pendingBots.get(sessionId)).toBe('ada');
			const tree = path.join(folder, 'site-worktrees', 'idea');
			expect(treeWorkspace(sessionId)).toEqual({ ...currentWorkspace(), files: tree, git: at('.git') });
			rmSync(tree, { recursive: true });
			expect(() => treeWorkspace(sessionId)).toThrow(tree);
		});
	});

	it('stops when a link takes the place of its repository, or the workspace excludes a folder of it', async () => {
		const { id } = createWorkspace(site);
		await withinWorkspace(id, async () => {
			const { sessionId } = await startTree(CHAT, 'idea');
			const files = treeWorkspace(sessionId)!.files;
			const real = path.join(folder, 'moved');
			renameSync(at('.git'), real);
			symlinkSync(real, at('.git'), 'junction');
			expect(() => treeWorkspace(sessionId)).toThrow(at('.git'));
			rmSync(at('.git'));
			renameSync(real, at('.git'));
			expect(treeWorkspace(sessionId)!.files).toBe(files);
			excludeFolders(id, ['docs']);
			expect(() => treeWorkspace(sessionId)).toThrow('excludes');
		});
	});

	it('works in it after a restart too when nothing was sent in it yet', async () => {
		const { id } = createWorkspace(site);
		await withinWorkspace(id, async () => {
			const { sessionId } = await startTree(CHAT, 'idea');
			pendingWorktrees.clear();
			expect(treeWorkspace(sessionId)).toBeUndefined();
			restoreTrees();
			expect(treeWorkspace(sessionId)?.files).toBe(path.join(folder, 'site-worktrees', 'idea'));

			keptTrees().set('trees', { [CHAT]: { folder: site } as never });
			restoreTrees();
			expect(pendingWorktrees.has(CHAT)).toBe(false);
		});
	});
});

describe('the worktree kept for a chat that was not sent yet', () => {
	it('is forgotten once the first message is sent, and those of the other chats are kept', async () => {
		const { id } = createWorkspace(site);
		await withinWorkspace(id, async () => {
			const sent = await startTree(CHAT, 'idea');
			const open = await startTree(CHAT, 'other');
			ensureSession(Object.assign(createSessionState(), { id: sent.sessionId, folderName: sent.sessionId, sessionsPath: currentWorkspace().sessions, workspace: id, category: 'main' }));
			expect(Object.keys(keptTrees().get('trees'))).toEqual([open.sessionId]);
			expect(treeWorkspace(sent.sessionId)?.files).toBe(path.join(folder, 'site-worktrees', 'idea'));
		});
	});
});

(process.platform === 'win32' ? describe.skip : describe)('the pull request of the branch', () => {
	const gh = (answer: object | string): void => {
		const bin = path.join(folder, 'bin');
		mkdirSync(bin, { recursive: true });
		writeFileSync(path.join(bin, 'answer'), typeof answer === 'string' ? answer : JSON.stringify(answer));
		writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\ncat "${path.join(bin, 'answer')}"\n`);
		chmodSync(path.join(bin, 'gh'), 0o755);
		process.env.PATH = [bin, environment.PATH].join(path.delimiter);
	};
	const pull = { number: 7, title: 'Login', url: 'https://github.com/a/b/pull/7', state: 'OPEN', isDraft: false };

	it.each([
		[[{ conclusion: 'SUCCESS' }, { state: 'SUCCESS' }, { conclusion: 'SKIPPED' }], 'passed'],
		[[{ conclusion: 'SUCCESS' }, { conclusion: 'FAILURE' }, { status: 'IN_PROGRESS' }], 'failed'],
		[[{ conclusion: 'SUCCESS' }, { conclusion: '', status: 'IN_PROGRESS' }], 'pending'],
		[[], undefined],
	])('tells where its checks are: %j', async (statusCheckRollup, checks) => {
		gh({ ...pull, statusCheckRollup });
		await expect(pullRequest(site)).resolves.toEqual({ number: 7, title: 'Login', url: pull.url, state: 'open', ...(checks ? { checks } : {}) });
	});

	it.each([
		[{ isDraft: true }, 'draft'],
		[{ state: 'MERGED' }, 'merged'],
		[{ state: 'CLOSED', isDraft: true }, 'closed'],
	])('tells its state for %j', async (more, state) => {
		gh({ ...pull, ...more });
		await expect(pullRequest(site)).resolves.toMatchObject({ state });
	});

	it('is not asked for in a sealed case', async () => {
		gh(pull);
		const { id } = createWorkspace(site);
		await expect(withinWorkspace(id, () => pullRequest(site))).resolves.toMatchObject({ number: 7 });
		setSealed(id, true);
		await expect(withinWorkspace(id, () => pullRequest(site))).resolves.toBeUndefined();
	});

	it('is none when gh has no answer', async () => {
		gh('no pull requests found');
		await expect(pullRequest(site)).resolves.toBeUndefined();
		await expect(pullRequest(folder)).resolves.toBeUndefined();
	});
});
