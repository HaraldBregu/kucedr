import type { PersistedTaskState, TaskSchedule } from '../../../../src/main/tasks';

const mockStore: { state: PersistedTaskState } = { state: { schedules: [] } };
const mockEmit = jest.fn();
const mockStream = jest.fn();

jest.mock('../../../../src/main/shared/agent_location', () => ({
	agentLocation: () => '/tmp/kucedr-agent-tasks-stop',
}));
jest.mock('../../../../src/main/tasks/tasks_store', () => ({
	getTaskState: () => JSON.parse(JSON.stringify(mockStore.state)),
	setTaskState: (next: PersistedTaskState) => {
		mockStore.state = next;
	},
}));
jest.mock('../../../../src/main/events/emit', () => ({
	emit: (...args: unknown[]) => mockEmit(...args),
}));
jest.mock('../../../../src/main/agent/permissions', () => ({
	rejectPendingToolPermissions: jest.fn(),
}));
jest.mock('../../../../src/main/agent/skills', () => ({
	parseSkillCommand: (message: string) => ({ message }),
}));
jest.mock('../../../../src/main/agent/session', () => {
	const actual = jest.requireActual('../../../../src/main/agent/session');
	return {
		...actual,
		init: (state: { id: string }, _config: unknown, input: { sessionId: string }) => {
			state.id = input.sessionId;
		},
		resolveSessionId: (sessionId: string | undefined, _location: string, category: string) =>
			sessionId ?? `${category}-session`,
		tryAppendRun: jest.fn(),
	};
});
jest.mock('../../../../src/main/agent/runner/run_stream', () => ({
	stream: (...args: unknown[]) => mockStream(...args),
}));

import { Agent } from '../../../../src/main/agent/agent';
import type { ExecSandbox } from '../../../../src/main/agent/sandbox';
import { isRunning, runScheduleNow, stopRun } from '../../../../src/main/tasks';

const taskId = '11111111-1111-4111-8111-111111111111';
const first = { id: 'q1', text: 'first', attempts: 1 };
const second = { id: 'q2', text: 'second', attempts: 0 };

function schedule(): TaskSchedule {
	return {
		id: taskId,
		name: 'Queued task',
		enabled: false,
		prompt: 'Do the work',
		sessionIds: [],
		failures: 1,
		queue: { items: [first, second], dead: [] },
		createdAt: '2026-12-01T00:00:00.000Z',
		updatedAt: '2026-12-01T00:00:00.000Z',
	};
}

async function until(done: () => boolean): Promise<void> {
	while (!done()) await new Promise((resolve) => setImmediate(resolve));
}

let agent: Agent;
let release = (): void => undefined;

afterEach(() => {
	release();
	agent.destroy();
	jest.restoreAllMocks();
});

const emitted = (): string[] => mockEmit.mock.calls.map((call) => call[0] as string);
const modelCalls = (): number =>
	mockStream.mock.calls.filter((call) => call[2].agentId === 'tasks').length;

it('keeps the queue item of a task stopped while it waits for an agent slot', async () => {
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});
	mockStream.mockImplementation(
		(
			_config: unknown,
			_session: unknown,
			input: { agentId: string; sessionId: string },
			signal: AbortSignal
		) =>
			(async function* () {
				if (input.agentId !== 'tasks') await held;
				if (signal.aborted) return;
				yield {
					type: 'run_finished',
					result: {
						text: 'reply',
						model: 'model',
						toolCalls: [],
						numTurns: 1,
						subtype: 'success',
						sessionId: input.sessionId,
						stopReason: 'end_turn',
					},
				};
			})()
	);
	jest.spyOn(console, 'info').mockImplementation(() => undefined);
	mockStore.state = { schedules: [schedule()] };
	agent = new Agent({ reset: jest.fn() } as unknown as ExecSandbox);
	agent.start({ info: jest.fn(), error: jest.fn() });
	const active = ['active-1', 'active-2', 'active-3'].map((id) =>
		agent.send('active', 'main', { type: 'default', runId: id, sessionId: id })
	);
	await until(() => mockStream.mock.calls.length === 3);

	runScheduleNow(taskId);
	await until(() => agent.isBusy('tasks'));
	stopRun(taskId);
	await until(() => !isRunning(taskId));

	const stopped = mockStore.state.schedules[0]!;
	expect(modelCalls()).toBe(0);
	expect(stopped.queue).toEqual({ items: [first, second], dead: [] });
	expect(stopped.failures).toBe(1);
	expect(stopped.runs).toHaveLength(1);
	expect(stopped.runs![0]).toMatchObject({ cancelled: true, trigger: 'manual' });
	expect(stopped.runs![0]).not.toHaveProperty('error');
	expect(stopped.lastRun).not.toHaveProperty('error');
	expect(stopped.spend).toMatchObject({ tokens: 0, costMicros: 0, unknownCalls: 0 });
	expect(emitted()).toEqual(['task.started', 'task.stopped']);

	release();
	await Promise.all(active);
	runScheduleNow(taskId);
	await until(() => !isRunning(taskId));

	const done = mockStore.state.schedules[0]!;
	expect(modelCalls()).toBe(1);
	expect(done.queue).toEqual({ items: [second], dead: [] });
	expect(done.failures).toBe(0);
	expect(done.runs).toHaveLength(2);
	expect(done.runs![0]).not.toHaveProperty('cancelled');
	expect(done.runs![0]).not.toHaveProperty('error');
	expect(emitted().filter((type) => type === 'task.finished')).toHaveLength(1);
	expect(emitted()).not.toContain('task.failed');
});
