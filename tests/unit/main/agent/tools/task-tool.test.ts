const tasks = {
	createTask: jest.fn((request: unknown) => request),
	deleteTask: jest.fn(),
	getTask: jest.fn(() => ({ enabled: true })),
	listTasks: jest.fn(() => []),
	runTaskNow: jest.fn(() => 'run'),
	updateTask: jest.fn((_id: string, request: unknown) => request),
};
jest.mock('../../../../../src/main/tasks', () => tasks);
jest.mock('../../../../../src/main/tasks/tasks_store', () => ({ taskStorePath: '/tasks.json' }));

import { executionScope } from '../../../../../src/main/agent/execution/scope';
import { taskTool } from '../../../../../src/main/agent/tools/tasks/task';

const scope = { ownerId: 'o', source: 'interactive' as const, sessionId: 'chat-1', runId: 'run' };
const run = (input: Record<string, unknown>, profile?: 'tasks' | 'chat') =>
	executionScope.run({ ...scope, ...(profile ? { profile } : {}) }, () => taskTool.run(input));

beforeEach(() => jest.clearAllMocks());

it('creates disabled tasks without tools from the originating chat', async () => {
	await expect(run({ action: 'create', request: { name: 'Nightly', prompt: 'do it' } })).resolves.toEqual({
		name: 'Nightly',
		prompt: 'do it',
		toolsAllow: [],
		enabled: false,
		originChatId: 'chat-1',
	});
	await expect(run({ action: 'create', request: { name: 'Nightly' } })).rejects.toThrow('request.prompt');
});

it('pauses a task whose prompt or schedule changes and needs an id to change it', async () => {
	await expect(run({ action: 'update', taskId: 't1', request: { prompt: 'new' } })).resolves.toEqual({
		prompt: 'new',
		enabled: false,
	});
	await expect(run({ action: 'update', taskId: 't1', request: { name: 'Renamed' } })).resolves.toEqual({
		name: 'Renamed',
	});
	await expect(run({ action: 'update', request: { name: 'x' } })).rejects.toThrow('needs taskId');
	await expect(run({ action: 'update', taskId: 't1' })).rejects.toThrow('at least one field');
});

it('refuses to run a disabled task', async () => {
	tasks.getTask.mockReturnValueOnce({ enabled: false });
	await expect(run({ action: 'run', taskId: 't1' })).rejects.toThrow('disabled');
	await expect(run({ action: 'run', taskId: 't1' })).resolves.toBe('run');
});

it('lets a scheduled task only list tasks', async () => {
	await expect(run({ action: 'list' }, 'tasks')).resolves.toEqual([]);
	for (const action of ['create', 'update', 'delete', 'run'])
		await expect(run({ action, taskId: 't1' }, 'tasks')).rejects.toThrow('only list');
	expect(tasks.deleteTask).not.toHaveBeenCalled();
	expect(tasks.runTaskNow).not.toHaveBeenCalled();
});

it('declares write access to the task store for every action but list', () => {
	expect(taskTool.access!({ action: 'list' })).toEqual({});
	expect(taskTool.access!({ action: 'delete', taskId: 't1' })).toEqual({ write: ['/tasks.json'], managed: true });
});
