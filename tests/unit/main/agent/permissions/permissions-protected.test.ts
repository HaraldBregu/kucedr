import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-protected-')));
const home = path.join(root, 'home');
const data = path.join(root, 'data');
jest.spyOn(os, 'homedir').mockReturnValue(home);
process.env.KUCEDR_E2E_DATA_ROOT = data;
for (const name of ['CODEX_HOME', 'XDG_DATA_HOME', 'APPDATA', 'LOCALAPPDATA']) delete process.env[name];

import { getPermissions } from '../../../../../src/main/agent/agent_store';
import { createRunContext } from '../../../../../src/main/agent/context';
import { namedCredentials } from '../../../../../src/main/agent/permissions/named';
import { protectedRoots } from '../../../../../src/main/agent/permissions/protected';
import { isProtectedTarget } from '../../../../../src/main/agent/permissions/protected_target';
import { pruneUses } from '../../../../../src/main/agent/permissions/prune';
import { recordUse } from '../../../../../src/main/agent/permissions/record';
import type { PermissionRequest } from '../../../../../src/main/agent/permissions/permission_resolution';
import type { PermissionsSchema, ToolAccess } from '../../../../../src/main/agent/permissions/permissions_types';
import { resolvePermission } from '../../../../../src/main/agent/permissions/resolve_permission';
import { readUses, usesFile } from '../../../../../src/main/agent/permissions/uses';
import { skillSourcesStore } from '../../../../../src/main/agent/skills/skills_sources_store';
import { resolveWorkspace } from '../../../../../src/main/workspaces/resolve';
import { workspaceScope } from '../../../../../src/main/workspaces/scope';
import { withinWorkspace } from '../../../../../src/main/workspaces/within';
import { writeWorkspaces } from '../../../../../src/main/workspaces/write';
import type { AgentToolUse } from '../../../../../src/shared/agent_tools';

const SHOP = randomUUID();
const CASE = randomUUID();
const OWN_CHAT = randomUUID();
const SHOP_CHAT = randomUUID();
const at = (...names: string[]): string => path.join(root, ...names);
const write = (file: string, content = 'x'): string => {
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(file, content);
	return file;
};
const everything: PermissionsSchema = Object.fromEntries(
	(['read', 'write', 'exec'] as const).map((kind) => [kind, { allow: [{ root: path.parse(root).root, recursive: true }], deny: [] }])
) as never;
const decide = (access: ToolAccess, options: Partial<PermissionRequest> = {}) => resolvePermission({ access, permissions: everything, interactive: true, ...options });

beforeEach(() => {
	fs.mkdirSync(home, { recursive: true });
	for (const name of ['workspace', 'library', 'memory', 'skills', 'mcp/servers', 'sealed']) fs.mkdirSync(path.join(data, name), { recursive: true });
	for (const name of ['shop', 'case']) fs.mkdirSync(at(name), { recursive: true });
	writeWorkspaces([
		{ id: SHOP, name: 'Shop', folder: at('shop') },
		{ id: CASE, name: 'Case', folder: at('case'), sealed: true },
	]);
	write(path.join(data, 'sessions', OWN_CHAT, 'info.json'), JSON.stringify({ type: 'main' }));
	write(path.join(data, 'sessions', SHOP_CHAT, 'info.json'), JSON.stringify({ type: 'main', workspace: SHOP }));
});
afterEach(() => {
	skillSourcesStore.set('folders', []);
	skillSourcesStore.set('enabled', []);
	fs.rmSync(root, { recursive: true, force: true });
});
afterAll(() => jest.restoreAllMocks());

it.each([
	'home/.ssh/id_ed25519',
	'home/.aws/credentials',
	'home/.gnupg/secring.gpg',
	'home/.config/gh/hosts.yml',
	'home/.netrc',
	'home/.docker/config.json',
	'home/.kube/config',
	'data/providers/openai.json',
	'data/settings/chat.json',
	'data/mcp/config.json',
	'data/credentials/key',
	'data/browser/Cookies',
	'data/plugins/settings.json',
	'data/coder/claude/auth.json',
	'data/memory/MEMORY.md',
	'data/rag/index.sqlite',
	`data/sealed/${CASE}/memory/MEMORY.md`,
	`data/sessions/${SHOP_CHAT}/messages.json`,
	`data/attachments/${SHOP_CHAT}/scan.pdf`,
	'data/coder/sessions/chat.json',
	'data/coder/workspaces/shop.json',
	'data/proposals/task/run/plan.md',
	'shop/plan.md',
	'case/plan.md',
])('keeps %s from an agent even where the user allowed the whole disk', (name) => {
	const file = write(at(name));
	expect(decide({ read: [file] }).mode).toBe('deny');
	expect(decide({ write: [file] }).mode).toBe('deny');
});

it('leaves the workspace, the library, the chats of the workspace and the servers of the app readable', () => {
	for (const name of ['workspace/plan.md', 'library/a.png', `sessions/${OWN_CHAT}/messages.json`, `attachments/${OWN_CHAT}/scan.pdf`, 'mcp/servers/mine/index.js', 'coder/projects.json'])
		expect([name, decide({ read: [write(path.join(data, name))] }).mode]).toEqual([name, 'allow']);
	for (const name of ['workspace/plan.md', 'library/a.png'])
		expect([name, decide({ write: [path.join(data, name)] }).mode]).toEqual([name, 'allow']);
});

it.each(['home/.zshrc', 'home/.bash_profile', 'data/apps.json', 'data/mcp/servers/mine/index.js'])('lets %s be read and never written', (name) => {
	const file = write(at(name));
	expect(isProtectedTarget(file, 'read')).toBe(false);
	expect(isProtectedTarget(file, 'write')).toBe(true);
});

it('follows a link in the workspace to where it leads', () => {
	write(at('home/.ssh/id_rsa'));
	fs.symlinkSync(at('home/.ssh'), path.join(data, 'workspace', 'notes'));
	expect(decide({ read: [path.join(data, 'workspace', 'notes', 'id_rsa')] }).mode).toBe('deny');
	expect(decide({ write: [path.join(data, 'workspace', 'notes', 'new')] }).mode).toBe('deny');
});

it('does not open the settings of the app when the workspace folder was replaced by a link to them', () => {
	fs.mkdirSync(path.join(data, 'settings'), { recursive: true });
	fs.rmSync(path.join(data, 'workspace'), { recursive: true });
	fs.symlinkSync(path.join(data, 'settings'), path.join(data, 'workspace'));
	expect(protectedRoots().writable).toEqual([path.join(data, 'library'), path.join(data, 'skills')]);
	expect(decide({ write: [path.join(data, 'workspace', 'chat.json')] }).mode).toBe('deny');
});

it('gives an agent in a sealed case its own folders and none of the others', () => {
	const own = write(path.join(data, 'sealed', CASE, 'library', 'a.png'));
	const shared = write(path.join(data, 'library', 'a.png'));
	withinWorkspace(CASE, () => {
		expect(decide({ read: [own, write(at('case/plan.md'))] }).mode).toBe('allow');
		expect(decide({ read: [shared] }).mode).toBe('deny');
		expect(decide({ read: [write(path.join(data, 'workspace', 'plan.md'))] }).mode).toBe('deny');
	});
	withinWorkspace(SHOP, () => expect(decide({ read: [own] }).mode).toBe('deny'));
});

it('lets a task that proposes its changes work in its own copy, not in that of another task', () => {
	const copy = path.join(data, 'proposals', 'own', 'run', 'files');
	const own = write(path.join(copy, 'plan.md'));
	const other = write(path.join(data, 'proposals', 'other', 'run', 'files', 'plan.md'));
	workspaceScope.run({ ...resolveWorkspace(SHOP), files: copy }, () => {
		expect(decide({ read: [own] }).mode).toBe('allow');
		expect(decide({ write: [own] }).mode).toBe('allow');
		expect(decide({ read: [other] }).mode).toBe('deny');
		expect(decide({ write: [other] }).mode).toBe('deny');
	});
});

it('opens a skill folder in another workspace to be read, not the rest of it', () => {
	const skill = write(at('shop/skills/tidy/SKILL.md'));
	const plan = write(at('shop/plan.md'));
	expect(decide({ read: [skill] }).mode).toBe('deny');
	skillSourcesStore.set('folders', [{ id: 'mine', name: 'Mine', directory: at('shop/skills') }]);
	skillSourcesStore.set('enabled', ['mine']);
	expect(resolvePermission({ access: { read: [skill] }, permissions: getPermissions(), interactive: false }).mode).toBe('allow');
	expect(decide({ write: [skill] }).mode).toBe('deny');
	expect(decide({ read: [plan] }).mode).toBe('deny');
});

describe('what is asked about each time', () => {
	it.each(['.env', '.env.local', 'server.pem', 'id_rsa', 'cert.p12'])('is reading %s in the workspace', (name) => {
		const file = write(path.join(data, 'workspace', name));
		expect(decide({ read: [file] })).toMatchObject({ mode: 'ask', reason: 'credential_file', approvalTargets: [file], persistable: false });
		expect(decide({ read: [file] }, { interactive: false }).mode).toBe('deny');
	});

	it('is reading one by a link with a name that says nothing', () => {
		const link = path.join(data, 'workspace', 'notes.txt');
		fs.symlinkSync(write(path.join(data, 'workspace', '.env')), link);
		expect(decide({ read: [link] })).toMatchObject({ mode: 'ask', reason: 'credential_file' });
	});

	it('is reading what a program keeps to sign in, and the history of the shell', () => {
		for (const name of ['.npmrc', '.zsh_history', '.config/gcloud/credentials.db', '.codex/auth.json', '.local/share/opencode/auth.json'])
			expect([name, decide({ read: [write(path.join(home, name))] }).reason]).toEqual([name, 'credential_file']);
	});

	it.each(['.git/hooks/pre-commit', '.claude/settings.json', '.vscode/tasks.json', '.mcp.json', '.GIT/config', '.git./config'])('is writing %s, which runs or steers programs', (name) => {
		const file = path.join(data, 'workspace', name);
		expect(decide({ write: [file] })).toMatchObject({ mode: 'ask', reason: 'sensitive_operation', persistable: false });
		expect(decide({ read: [file] }).mode).toBe('allow');
		expect(decide({ write: [file], managed: true }).mode).toBe('allow');
	});

	it('is a call that leaves the sandbox', () => {
		expect(decide({ exec: [path.join(data, 'workspace')], host: true })).toMatchObject({ mode: 'ask', reason: 'host_execution', persistable: false });
	});
});

describe('an answer that can be kept', () => {
	const permissions = (): PermissionsSchema => getPermissions();

	it('is one for a folder, never for the whole home, disk or data folder', () => {
		const ask = (target: string) => decide({ read: [target], folders: true }, { permissions: permissions() });
		fs.mkdirSync(path.join(home, 'projects', 'app'), { recursive: true });
		expect(ask(path.join(home, 'projects', 'app'))).toMatchObject({ mode: 'ask', persistable: true, grants: [{ kind: 'read', root: path.join(home, 'projects', 'app') }] });
		for (const broad of [home, root, path.parse(root).root, data, path.join(home, 'projects', '[app]')]) expect([broad, ask(broad)]).toMatchObject([broad, { mode: 'ask', persistable: false }]);
		expect(ask(path.join(data, 'library'))).toMatchObject({ mode: 'ask', persistable: true });
	});

	it('does not hold for a rule on a link an agent could have put there', () => {
		const target = write(at('home/secrets/list.txt'));
		const link = path.join(data, 'workspace', 'link');
		fs.symlinkSync(path.dirname(target), link);
		const given = permissions();
		given.read.allow.push({ root: link, recursive: true });
		expect(decide({ read: [path.join(link, 'list.txt')] }, { permissions: given }).mode).toBe('ask');
		given.read.allow.push({ root: path.dirname(target), recursive: true });
		expect(decide({ read: [path.join(link, 'list.txt')] }, { permissions: given }).mode).toBe('allow');
	});

	it('names the sites a command wants to reach that are not allowed yet', () => {
		const access = { exec: [path.join(data, 'workspace')], hosts: ['npmjs.org', 'evil.example', 'evil.example'] };
		const allowed = { permissions: permissions(), hostAllowed: (host: string) => host === 'npmjs.org' };
		expect(decide(access, allowed)).toMatchObject({ mode: 'ask', reason: 'network_access', hosts: ['evil.example'], approvalTargets: ['evil.example'], persistable: true });
		expect(decide(access, { ...allowed, interactive: false }).mode).toBe('deny');
	});

	it('is not needed again for a file the run made or a folder it was let into', () => {
		const context = createRunContext().fileAccess;
		const folder = path.join(home, 'out');
		const made = write(path.join(folder, 'made.txt'));
		expect(decide({ write: [made] }, { permissions: permissions(), context }).mode).toBe('ask');
		context.createdFiles.add(made);
		expect(decide({ write: [made] }, { permissions: permissions(), context }).mode).toBe('allow');
		expect(decide({ write: [path.join(folder, 'other.txt')] }, { permissions: permissions(), context }).mode).toBe('ask');
		context.readDirectories.add(folder);
		expect(decide({ read: [path.join(folder, 'other.txt')] }, { permissions: permissions(), context }).mode).toBe('allow');
		expect(decide({ read: [path.join(folder, 'other')], folders: true }, { permissions: permissions(), context }).mode).toBe('ask');
	});

	it('is needed for each write to a skill, also to one the run made', () => {
		const context = createRunContext().fileAccess;
		const skill = write(path.join(data, 'skills', 'tidy', 'SKILL.md'));
		context.createdFiles.add(skill);
		expect(decide({ write: [skill] }, { permissions: permissions(), context }).mode).toBe('ask');
	});

	it('is needed where a skill folder in the workspace became a link to another folder', () => {
		const skills = path.join(data, 'workspace', 'skills');
		const list = write(at('home/secrets/list.txt'));
		skillSourcesStore.set('folders', [{ id: 'mine', name: 'Mine', directory: skills }]);
		skillSourcesStore.set('enabled', ['mine']);
		fs.symlinkSync(path.dirname(list), skills);
		expect(decide({ read: [list] }, { permissions: permissions() }).mode).toBe('ask');
	});
});

it('finds the files with secrets a command names, but for those it cannot reach anyway', () => {
	const workspace = path.join(data, 'workspace');
	const env = write(path.join(workspace, '.env'));
	const key = write(path.join(workspace, 'my keys', 'server.pem'));
	write(path.join(home, '.npmrc'));
	write(path.join(home, '.ssh', 'id_rsa'));
	write(path.join(workspace, 'readme.md'));
	expect(namedCredentials('cat .env readme.md && base64 < "my keys/server.pem"', workspace)).toEqual([env, key]);
	expect(namedCredentials(`cat ./.env;cat '${env}'`, workspace)).toEqual([env]);
	expect(namedCredentials('source ../workspace/.env', workspace)).toEqual([env]);
	expect(namedCredentials('cat ~/.npmrc ~/.ssh/id_rsa .env.missing readme.md', workspace)).toEqual([]);
});

describe('the record of what tools were let do', () => {
	const use = (tool: string, day = 1): AgentToolUse => ({ time: `2026-12-0${day}T00:00:00.000Z`, principal: 'chat', tool, scope: 'write', resource: [], decision: 'allow' }) as AgentToolUse;

	it('reads the latest first, past a line that is damaged', () => {
		expect(readUses()).toEqual([]);
		recordUse(use('one'));
		fs.appendFileSync(usesFile(), 'half a li\n');
		recordUse(use('two'));
		recordUse(use('three'));
		expect(readUses().map(({ tool }) => tool)).toEqual(['three', 'two', 'one']);
		expect(readUses(1).map(({ tool }) => tool)).toEqual(['three']);
	});

	it('forgets what is older than asked and keeps the rest in order', () => {
		for (const day of [1, 2, 3]) recordUse(use(`day ${day}`, day));
		fs.appendFileSync(usesFile(), 'half a li\n');
		pruneUses(Date.parse('2026-12-02T00:00:00.000Z'));
		expect(readUses().map(({ tool }) => tool)).toEqual(['day 3', 'day 2']);
		expect(fs.readFileSync(usesFile(), 'utf8')).toContain('half a li');
	});

	it('keeps the last thousand once it grew past a megabyte', () => {
		recordUse(use('x'.repeat(400)));
		fs.appendFileSync(usesFile(), fs.readFileSync(usesFile(), 'utf8').repeat(2_500));
		recordUse(use('latest'));
		expect(fs.readFileSync(usesFile(), 'utf8').trim().split('\n')).toHaveLength(1_001);
		expect(readUses(1)[0].tool).toBe('latest');
	});
});
