const mockAssociateSession = jest.fn();
const mockSetTaskRunner = jest.fn();
const mockStartTask = jest.fn().mockResolvedValue(undefined);

jest.mock('../../../../src/main/shared/agent_location', () => ({
	agentLocation: () => '/tmp/kucedr-agent-tasks',
}));
jest.mock('../../../../src/main/tasks', () => ({
	associateSession: (...args: unknown[]) => mockAssociateSession(...args),
	initTask: jest.fn(),
	destroyTask: jest.fn(),
	resolveRuntime: jest.fn(() => ({ providerId: 'task-provider', modelId: 'task-model' })),
	allowance: (schedule: { ceilings?: { monthMicros?: number }; spend?: { costMicros: number } }) =>
		schedule.ceilings?.monthMicros === undefined
			? undefined
			: schedule.ceilings.monthMicros - (schedule.spend?.costMicros ?? 0),
	setTaskRunner: (...args: unknown[]) => mockSetTaskRunner(...args),
	startTask: (...args: unknown[]) => mockStartTask(...args),
}));
jest.mock('../../../../src/main/agent/permissions', () => ({
	rejectPendingToolPermissions: jest.fn(),
}));

import { Agent } from '../../../../src/main/agent/agent';
import type { ExecSandbox } from '../../../../src/main/agent/sandbox';
import type { AgentRunOutcome } from '../../../../src/main/agent/state/state_types';
import type { TaskRunner, TaskSchedule } from '../../../../src/main/tasks';
import { TASKS_BUILTIN_TOOL_IDS } from '../../../../src/shared/agent_tools';

const dispatched = (agent: Agent) =>
	jest.spyOn(
		agent as unknown as { dispatch(...args: Parameters<Agent['send']>): Promise<AgentRunOutcome> },
		'dispatch'
	);
const ended = (text: string): AgentRunOutcome => ({ text, stopReason: 'end_turn' });

it('runs scheduled agents while honoring saved tool restrictions', async () => {
	const sandbox = { reset: jest.fn() } as unknown as ExecSandbox;
	const agent = new Agent(sandbox);
	const send = dispatched(agent).mockResolvedValue(ended('done'));
	agent.start({ info: jest.fn(), error: jest.fn() });
	const runner = mockSetTaskRunner.mock.calls[0][0] as TaskRunner;
	const schedule = (toolsAllow?: string[]): TaskSchedule => ({
		id: 'schedule-1',
		name: 'Daily task',
		enabled: true,
		prompt: 'Do the work',
		toolsAllow,
		createdAt: '2026-08-11T00:00:00.000Z',
		updatedAt: '2026-08-11T00:00:00.000Z',
	});

	const signal = new AbortController().signal;
	await runner(schedule(), signal);
	await runner(schedule([]), signal);
	await runner(schedule(['read', 'bash']), signal);
	await runner({ ...schedule(), skills: ['reports'], mcp: ['notes'] }, signal);

	const every = [...TASKS_BUILTIN_TOOL_IDS];
	const restrictions = [
		{ toolsDeny: [], picks: {} },
		{ toolsDeny: every, picks: { mcp: [] } },
		{ toolsDeny: every.filter((id) => id !== 'read' && id !== 'bash'), picks: { mcp: [] } },
		{ toolsDeny: [], picks: { skills: ['reports'], mcp: ['notes'] } },
	];
	for (const [index, call] of send.mock.calls.entries()) {
		expect(call).toEqual([
			'Do the work',
			'tasks',
			{
				type: 'background',
				sessionId: mockAssociateSession.mock.calls[index][1],
				runId: expect.any(String),
				...restrictions[index],
				streamEvent: expect.any(Function),
				streaming: false,
				contextMode: 'minimal',
				providerId: 'task-provider',
				modelId: 'task-model',
				modelOptions: undefined,
			},
		]);
	}
	expect(mockAssociateSession.mock.calls).toHaveLength(4);
	for (const [taskId, sessionId] of mockAssociateSession.mock.calls) {
		expect(taskId).toBe('schedule-1');
		expect(sessionId).toMatch(/^[0-9a-f-]{36}$/);
	}
	expect(new Set(mockAssociateSession.mock.calls.map((call) => call[1])).size).toBe(4);

	agent.destroy();
});

it('gives a task with a token ceiling a token budget and reports where the run stopped', async () => {
	const agent = new Agent({ reset: jest.fn() } as unknown as ExecSandbox);
	const send = dispatched(agent);
	agent.start({ info: jest.fn(), error: jest.fn() });
	const runner = mockSetTaskRunner.mock.calls.at(-1)[0] as TaskRunner;
	const schedule: TaskSchedule = {
		id: 'schedule-2',
		name: 'Capped task',
		enabled: true,
		prompt: 'Do the work',
		sessionIds: [],
		ceilings: { runTokens: 1000 },
		createdAt: '2026-08-11T00:00:00.000Z',
		updatedAt: '2026-08-11T00:00:00.000Z',
	};
	const signal = new AbortController().signal;
	const free = { tokens: 0, costMicros: 0, unknownCalls: 0, credits: 0 };

	send.mockResolvedValueOnce(ended('done'));
	expect(await runner(schedule, signal)).toEqual({ usage: free });
	expect(send.mock.calls[0][2].budget?.limits).toEqual({ tokens: 1000 });

	send.mockImplementationOnce(async (_message, _agentId, options) => {
		options.budget?.reserveModel(600, 0)({ inputTokens: 600, outputTokens: 400 });
		return ended('partial');
	});
	expect(await runner(schedule, signal)).toEqual({
		error: 'The run stopped at its ceiling of 1000 tokens.',
		stopped: 'tokens',
		usage: free,
	});

	send.mockImplementationOnce(async (_message, _agentId, options) => {
		options.streamEvent?.({ type: 'model_usage', agentId: 'tasks', runId: 'run' });
		throw new Error('The provider is unreachable.');
	});
	expect(await runner(schedule, signal)).toEqual({ error: 'The provider is unreachable.' });

	agent.destroy();
});

it('stops a task run before the call that could cross its monthly ceiling', async () => {
	const agent = new Agent({ reset: jest.fn() } as unknown as ExecSandbox);
	const send = dispatched(agent);
	agent.start({ info: jest.fn(), error: jest.fn() });
	const runner = mockSetTaskRunner.mock.calls.at(-1)[0] as TaskRunner;
	const schedule: TaskSchedule = {
		id: 'schedule-3',
		name: 'Monthly task',
		enabled: true,
		prompt: 'Do the work',
		sessionIds: [],
		ceilings: { monthMicros: 1_000 },
		spend: { month: new Date().toISOString().slice(0, 7), tokens: 0, costMicros: 500, unknownCalls: 0 },
		createdAt: '2026-08-11T00:00:00.000Z',
		updatedAt: '2026-08-11T00:00:00.000Z',
	};
	const signal = new AbortController().signal;

	send.mockImplementationOnce(async (_message, _agentId, options) => {
		options.budget?.reserveModel(10, 10, 300)({ inputTokens: 10, outputTokens: 5 }, 300);
		options.budget?.reserveModel(10, 10, 300);
		return ended('partial');
	});
	expect(await runner(schedule, signal)).toMatchObject({
		error: 'The run stopped at its monthly cost ceiling.',
		stopped: 'month',
	});

	agent.destroy();
});
