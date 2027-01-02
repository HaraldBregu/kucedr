import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-task-coding-')));
process.env.KUCEDR_E2E_DATA_ROOT = path.join(root, 'data');
let mockRunner: TaskRunner;
jest.mock('../../../../src/main/tasks', () => ({
	...jest.requireActual('../../../../src/main/tasks'),
	associateSession: jest.fn(),
	initTask: jest.fn(),
	startTask: jest.fn(async () => undefined),
	setTaskRunner: (run: TaskRunner) => (mockRunner = run),
}));

import { Agent } from '../../../../src/main/agent/agent';
import { setHarness } from '../../../../src/main/agent/agent_store';
import type { ExecSandbox } from '../../../../src/main/agent/sandbox';
import type { Staff } from '../../../../src/main/agent/staff';
import { registry } from '../../../../src/main/agent/tools/core/process';
import { CodingSessions } from '../../../../src/main/coding/background';
import { updateProfile } from '../../../../src/main/profile';
import type { TaskRunner, TaskSchedule } from '../../../../src/main/tasks';
import { closeHooks } from '../../../../src/main/tasks/tasks_hook_close';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import { withinWorkspace } from '../../../../src/main/workspaces/within';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';
import type { MemoryService } from '../../../../src/shared/memory_types';
import { FakeCoder, lastReport, say } from './coder';

const memory = {
	capture: async () => undefined,
	read: async () => '# Memory\n\n## Preferences\n- Is allergic to nuts',
	getConfig: () => ({ includeInPrompt: true, enabled: true }),
} as unknown as MemoryService;
let coder: FakeCoder;
let coding: CodingSessions;
let agent: Agent;
const start = (more: Partial<TaskSchedule> = {}, signal = new AbortController().signal, options?: Parameters<TaskRunner>[2]) =>
	mockRunner({ id: 'daily', name: 'Daily', enabled: true, prompt: 'Tidy up', harness: { id: 'claude', modelId: 'opus' }, createdAt: '', updatedAt: '', ...more } as TaskSchedule, signal, options);

beforeEach(() => {
	fs.mkdirSync(resolveWorkspace('default').files, { recursive: true });
	coder = new FakeCoder();
	coding = new CodingSessions(coder.coder, path.join(root, `${randomUUID()}.json`));
	agent = new Agent({ reset: jest.fn() } as unknown as ExecSandbox, () => memory, coding);
	agent.start({ info: jest.fn(), error: jest.fn() });
});
afterEach(() => {
	agent.cancelAll();
	closeHooks();
});
afterAll(async () => {
	await lastReport();
	fs.rmSync(root, { recursive: true, force: true });
});

it('works in the folder of the task, on the model picked for it, and keeps its chat out of the list', async () => {
	const folder = path.join(root, 'shop');
	fs.mkdirSync(folder, { recursive: true });
	coder.script = say('Tidied.');
	const outcome = await start({ folder, originChatId: randomUUID() });
	expect(outcome).toMatchObject({ report: 'Tidied.' });
	expect(outcome).not.toHaveProperty('error');
	expect(coder.turns).toHaveLength(1);
	expect(coder.turns[0].request).toMatchObject({ input: 'Tidy up', modelId: 'opus', workingDirectory: folder, system: expect.stringContaining('Nobody reads along') });
	expect(agent.listSessions()).toEqual([]);
	expect(agent.listSessions('task')).toHaveLength(1);
});

it('works on the copy it is given and not in its folder', async () => {
	const [folder, files] = ['shop', 'copy'].map((name) => path.join(root, name));
	for (const dir of [folder, files]) fs.mkdirSync(dir, { recursive: true });
	await start({ folder }, undefined, { files });
	expect(coder.turns[0].request.workingDirectory).toBe(files);
});

it('runs in its own workspace, leads to no run of itself and leaves no command running', async () => {
	const folder = path.join(root, 'project');
	const workspaceId = randomUUID();
	fs.mkdirSync(folder, { recursive: true });
	writeWorkspaces([{ id: workspaceId, name: 'Project', folder }]);
	agent.staff = { ids: () => new Set(), asked: () => undefined, lead: jest.fn() } as unknown as Staff;
	const terminate = jest.spyOn(registry, 'terminate');
	await start({ workspaceId });
	expect(coder.turns[0].request.workingDirectory).toBe(folder);
	const [{ id }] = withinWorkspace(workspaceId, () => agent.listSessions('task'));
	expect(agent.staff.lead).toHaveBeenCalledWith(id, ['daily']);
	expect(terminate).toHaveBeenCalledWith(id);
	terminate.mockRestore();
	writeWorkspaces([]);
});

it('has none of the tools of the assistant, nobody being there to answer for them', async () => {
	await start();
	expect(coder.turns[0].tools?.list ?? []).toEqual([]);
});

it('is told nothing of the user, unlike a chat with them', async () => {
	await updateProfile('USER.md' as never, 'Is called Greta.');
	const sent = (): string => JSON.stringify(coder.turns.at(-1)!.request);
	await start();
	expect(sent()).toContain('Tidy up');
	expect(sent()).not.toMatch(/Greta|allergic/);

	setHarness({ id: 'claude' });
	await agent.send('What can I eat?', 'main', { type: 'default', sessionId: randomUUID() } as Parameters<Agent['send']>[2]);
	expect(sent()).toContain('Greta');
	expect(sent()).toContain('allergic');
});

it('does not run in a sealed case, whose log could not name what the coding agent does', async () => {
	const workspaceId = randomUUID();
	fs.mkdirSync(path.join(root, 'case'));
	writeWorkspaces([{ id: workspaceId, name: 'Case', folder: path.join(root, 'case'), sealed: true }]);
	await expect(start({ workspaceId })).resolves.toMatchObject({ error: expect.stringContaining('Remove the harness from this task') });
	expect(coder.turns).toEqual([]);
	expect(withinWorkspace(workspaceId, () => agent.listSessions('task'))).toEqual([]);
});

it('fails with the reason when the coding agent is signed out or breaks off', async () => {
	coder.signedIn = [];
	await expect(start()).resolves.toMatchObject({ error: expect.stringContaining('not signed in') });
	expect(coder.turns).toEqual([]);
	coder.signedIn = [{ id: 'claude', type: 'claude', name: 'Claude' }];
	coder.script = (_request, emit) => emit({ type: 'error', message: 'The limit of your plan is reached.' });
	await expect(start()).resolves.toMatchObject({ error: 'The limit of your plan is reached.' });
});

it('stops with the task', async () => {
	const controller = new AbortController();
	coder.script = async (_request, emit, turn) => {
		emit({ type: 'text-delta', delta: 'Working.' });
		controller.abort();
		await turn.cancelled;
	};
	await expect(start({}, controller.signal)).resolves.toMatchObject({ cancelled: true });
});
