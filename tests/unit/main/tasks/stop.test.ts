import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { PersistedTaskState, TaskSchedule } from '../../../../src/main/tasks/tasks_types';

const mockStore: { state: PersistedTaskState } = { state: { schedules: [] } };
const mockEmit = jest.fn();
const mockCopy: { root: string; delay?: () => Promise<void> } = { root: '' };

jest.mock('../../../../src/main/tasks/tasks_store', () => ({
	getTaskState: () => JSON.parse(JSON.stringify(mockStore.state)),
	setTaskState: (next: PersistedTaskState) => {
		mockStore.state = next;
	},
}));
jest.mock('../../../../src/main/events/emit', () => ({
	emit: (...args: unknown[]) => mockEmit(...args),
}));
jest.mock('../../../../src/main/workspaces/resolve', () => ({
	resolveWorkspace: () => ({ files: mockCopy.root }),
}));
jest.mock('../../../../src/main/tasks/tasks_prepare', () => {
	const actual = jest.requireActual('../../../../src/main/tasks/tasks_prepare');
	return {
		prepare: async (source: string, dir: string): Promise<string> => {
			const work = await actual.prepare(source, dir);
			await mockCopy.delay?.();
			return work;
		},
	};
});

import { fire } from '../../../../src/main/tasks/tasks_fire';
import { running, setTaskRunner } from '../../../../src/main/tasks/tasks_module_state';
import { proposalDir } from '../../../../src/main/tasks/tasks_proposal_dir';
import { stopRun } from '../../../../src/main/tasks/tasks_stop_run';

const taskId = '22222222-2222-4222-8222-222222222222';
const item = { id: 'q1', text: 'first', attempts: 2 };
const runner = jest.fn();
const previous = process.env.KUCEDR_E2E_DATA_ROOT;
let base: string;

function schedule(overrides: Partial<TaskSchedule> = {}): TaskSchedule {
	return {
		id: taskId,
		name: 'Queued task',
		enabled: true,
		prompt: 'Do the work',
		sessionIds: [],
		failures: 2,
		queue: { items: [item], dead: [] },
		createdAt: '2026-12-01T00:00:00.000Z',
		updatedAt: '2026-12-01T00:00:00.000Z',
		...overrides,
	};
}

async function until(done: () => boolean): Promise<void> {
	while (!done()) await new Promise((resolve) => setImmediate(resolve));
}

const emitted = (): string[] => mockEmit.mock.calls.map((call) => call[0] as string);

beforeEach(async () => {
	base = await fs.mkdtemp(path.join(os.tmpdir(), 'kucedr-stop-'));
	process.env.KUCEDR_E2E_DATA_ROOT = base;
	mockCopy.root = path.join(base, 'workspace');
	mockCopy.delay = undefined;
	await fs.mkdir(mockCopy.root);
	await fs.writeFile(path.join(mockCopy.root, 'a.txt'), 'one');
	mockEmit.mockReset();
	runner.mockReset();
	setTaskRunner(runner);
});

afterEach(async () => {
	running.clear();
	setTaskRunner(undefined);
	process.env.KUCEDR_E2E_DATA_ROOT = previous;
	await fs.rm(base, { recursive: true, force: true });
});

it('charges what a stopped run used and counts it as neither a success nor a failure', async () => {
	const usage = { tokens: 120, costMicros: 30, unknownCalls: 0 };
	runner.mockImplementation(
		(_schedule: TaskSchedule, signal: AbortSignal) =>
			new Promise((resolve) =>
				signal.addEventListener('abort', () => resolve({ cancelled: true, usage }), { once: true })
			)
	);
	mockStore.state = { schedules: [schedule()] };

	expect(fire(taskId, 'manual')).toBe('started');
	await until(() => runner.mock.calls.length === 1);
	stopRun(taskId);
	await until(() => running.size === 0);

	const stopped = mockStore.state.schedules[0]!;
	expect(stopped.queue).toEqual({ items: [item], dead: [] });
	expect(stopped.failures).toBe(2);
	expect(stopped.enabled).toBe(true);
	expect(stopped.runs).toHaveLength(1);
	expect(stopped.runs![0]).toMatchObject({ cancelled: true, usage });
	expect(stopped.runs![0]).not.toHaveProperty('error');
	expect(stopped.lastRun).not.toHaveProperty('error');
	expect(stopped.spend).toMatchObject(usage);
	expect(emitted()).toEqual(['task.started', 'task.stopped']);
});

it('calls no model and leaves no proposal or copy when stopped while the folder is copied', async () => {
	let copied = false;
	let release = (): void => undefined;
	mockCopy.delay = () => {
		copied = true;
		return new Promise((resolve) => {
			release = resolve;
		});
	};
	runner.mockResolvedValue({});
	mockStore.state = { schedules: [schedule({ propose: true, ceilings: { monthMicros: 1_000 } })] };

	expect(fire(taskId, 'manual')).toBe('started');
	await until(() => copied);
	expect(await fs.readdir(proposalDir(taskId))).toHaveLength(1);
	stopRun(taskId);
	release();
	await until(() => running.size === 0);

	const stopped = mockStore.state.schedules[0]!;
	expect(runner).not.toHaveBeenCalled();
	expect(stopped.runs).toHaveLength(1);
	expect(stopped.runs![0]).toMatchObject({ cancelled: true });
	expect(stopped.runs![0]).not.toHaveProperty('proposal');
	expect(await fs.readdir(proposalDir(taskId))).toEqual([]);
	expect(stopped.queue).toEqual({ items: [item], dead: [] });
	expect(stopped.failures).toBe(2);
	expect(stopped.spend).toMatchObject({ tokens: 0, costMicros: 0, unknownCalls: 0 });
	expect(emitted()).toEqual(['task.started', 'task.stopped']);
});
