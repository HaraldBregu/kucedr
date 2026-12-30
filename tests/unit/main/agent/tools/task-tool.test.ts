const tasks = {
	createTask: jest.fn((request: unknown) => request),
	deleteTask: jest.fn(),
	getTask: jest.fn((): object => ({})),
	listTasks: jest.fn(() => []),
	runTaskNow: jest.fn(() => 'run'),
	updateTask: jest.fn((_id: string, request: unknown) => request),
};
jest.mock('../../../../../src/main/tasks', () => tasks);
jest.mock('../../../../../src/main/tasks/tasks_store', () => ({ taskStorePath: '/tasks.json' }));

import { executionScope, type ExecutionScope } from '../../../../../src/main/agent/execution/scope';
import { taskTool } from '../../../../../src/main/agent/tools/tasks/task';

const scope = { ownerId: 'o', source: 'interactive' as const, sessionId: 'chat-1', runId: 'run' };
const run = (input: Record<string, unknown>, more: Partial<ExecutionScope> = {}) =>
	executionScope.run({ ...scope, ...more }, () => taskTool.run(input));
const changed = (request: Record<string, unknown>) => run({ action: 'update', taskId: 't1', request });

beforeEach(() => jest.clearAllMocks());

it('creates tasks without powers that wait for approval, from the originating chat', async () => {
	const request = { name: 'Nightly', prompt: 'do it' };
	await expect(run({ action: 'create', request })).resolves.toEqual({
		...request,
		toolsAllow: [],
		skills: [],
		pending: true,
		originChatId: 'chat-1',
	});
	await expect(run({ action: 'create', request }, { source: 'task' })).resolves.not.toHaveProperty('originChatId');
	await expect(run({ action: 'create', request: { name: 'Nightly' } })).rejects.toThrow('request.prompt');
	await expect(run({ action: 'create', request: { prompt: 'do it' } })).rejects.toThrow('request.name');
	await expect(run({ action: 'create' })).rejects.toThrow('request.name');
});

it('creates a task with every setting the user named, still waiting for approval', async () => {
	const settings = {
		name: 'Nightly',
		description: 'for the news',
		prompt: 'do it',
		model: { providerId: 'openai', modelId: 'gpt' },
		effort: 'high',
		toolsAllow: ['read'],
		skills: ['writer'],
		mcp: ['mcp__mail__send'],
		folder: '/data',
		catchUp: true,
		propose: true,
	};
	await expect(
		run({
			action: 'create',
			request: { ...settings, start: { kind: 'schedule', cron: '0 9 * * *' }, ceilings: { runTokens: 1000, monthUsd: 2.5 }, pending: false },
		})
	).resolves.toEqual({
		...settings,
		trigger: { kind: 'schedule', cron: '0 9 * * *' },
		ceilings: { runTokens: 1000, monthMicros: 2_500_000 },
		pending: true,
		originChatId: 'chat-1',
	});
});

it('shows a task with its last runs only, and without the text of the changes they propose', async () => {
	const patch = 'x'.repeat(1_000);
	const task = {
		id: 't1',
		name: 'Nightly',
		sessionIds: ['s1', 's2'],
		runs: Array.from({ length: 8 }, (_, index) => ({ id: `r${index}`, status: 'ok', ...(index ? {} : { proposal: { state: 'open', patch } }) })),
	};
	const shown = {
		id: 't1',
		name: 'Nightly',
		runs: [{ id: 'r0', status: 'ok', proposal: 'open' }, ...[1, 2, 3, 4].map((index) => ({ id: `r${index}`, status: 'ok' }))],
	};
	tasks.listTasks.mockReturnValueOnce([task] as never);
	await expect(run({ action: 'list' })).resolves.toEqual([shown]);
	tasks.updateTask.mockReturnValueOnce(task);
	await expect(changed({ name: 'Nightly' })).resolves.toEqual(shown);
});

it.each([
	{ kind: 'files', folder: 'inbox' },
	{ kind: 'start' },
	{ kind: 'webhook' },
	{ kind: 'page', url: 'https://example.com', minutes: 30 },
	{ kind: 'event', bot: 'Adam', outcome: 'done' },
	{ kind: 'task', task: 't2', on: 'end' },
	{ kind: 'device', on: 'wake' },
	null,
])('takes the start %j', async (start) => {
	await expect(changed({ start })).resolves.toEqual({ trigger: start, pending: true });
});

it.each([
	{ start: { kind: 'page', url: 'https://example.com', minutes: 1 } },
	{ start: { kind: 'webhook', token: 'chosen by the model' } },
	{ start: { kind: 'device', on: 'shutdown' } },
	{ start: { kind: 'moon' } },
	{ ceilings: { monthUsd: 0 } },
	{ ceilings: { runTokens: -1 } },
	{ model: { providerId: '', modelId: 'gpt' } },
	{ effort: 'endless' },
	{ prompt: '  ' },
])('refuses %j', async (request) => {
	await expect(changed(request)).rejects.toThrow();
	expect(tasks.updateTask).not.toHaveBeenCalled();
});

it.each([
	{ prompt: 'new' },
	{ start: null },
	{ toolsAllow: ['bash'] },
	{ toolsAllow: [] },
	{ skills: ['writer'] },
	{ mcp: ['mcp__mail__send'] },
	{ folder: '/data' },
	{ folder: null },
	{ model: { providerId: 'openai', modelId: 'gpt' } },
	{ model: null },
	{ ceilings: {} },
	{ propose: false },
])('makes a task wait for approval again when it changes %j', async (request) => {
	await expect(changed(request)).resolves.toMatchObject({ pending: true });
});

it('leaves the approval alone for a new name and needs an id and a field to change it', async () => {
	await expect(changed({ name: 'Renamed' })).resolves.toEqual({ name: 'Renamed' });
	await expect(changed({ name: 'Renamed', pending: false })).resolves.toEqual({ name: 'Renamed' });
	await expect(run({ action: 'update', request: { name: 'x' } })).rejects.toThrow('needs taskId');
	await expect(run({ action: 'update', taskId: 't1' })).rejects.toThrow('at least one field');
	await expect(changed({})).rejects.toThrow('at least one field');
	await expect(run({ action: 'delete' })).rejects.toThrow('needs taskId');
	await expect(run({ action: 'run' })).rejects.toThrow('needs taskId');
});

it('refuses to run a task that waits for approval', async () => {
	tasks.getTask.mockReturnValueOnce({ pending: true });
	await expect(run({ action: 'run', taskId: 't1' })).rejects.toThrow('approval');
	expect(tasks.runTaskNow).not.toHaveBeenCalled();
	await expect(run({ action: 'run', taskId: 't1' })).resolves.toBe('run');
});

it('lets a scheduled task only list tasks', async () => {
	await expect(run({ action: 'list' }, { profile: 'tasks' })).resolves.toEqual([]);
	for (const action of ['create', 'update', 'delete', 'run'])
		await expect(run({ action, taskId: 't1' }, { profile: 'tasks' })).rejects.toThrow('only list');
	expect(tasks.deleteTask).not.toHaveBeenCalled();
	expect(tasks.runTaskNow).not.toHaveBeenCalled();
});

it('declares write access to the task store for every action but list, and asks before a run or a deletion', () => {
	expect(taskTool.access!({ action: 'list' })).toEqual({});
	expect(taskTool.access!({ action: 'delete', taskId: 't1' })).toEqual({ write: ['/tasks.json'], managed: true });
	const asks = (action: string): boolean | undefined => {
		const { capability } = taskTool;
		return typeof capability === 'function' ? capability({ action })?.approval : capability?.approval;
	};
	expect([asks('run'), asks('delete')]).toEqual([true, true]);
	expect(asks('list')).toBeFalsy();
});
