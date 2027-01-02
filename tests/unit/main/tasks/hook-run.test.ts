import http from 'node:http';
import type { PersistedTaskState, TaskSchedule } from '../../../../src/main/tasks/tasks_types';

let state: PersistedTaskState;

jest.mock('../../../../src/main/tasks/tasks_store', () => ({
	getTaskState: () => JSON.parse(JSON.stringify(state)),
	setTaskState: (next: PersistedTaskState) => {
		state = next;
	},
}));
jest.mock('../../../../src/main/events/emit', () => ({ emit: jest.fn() }));
jest.mock('../../../../src/main/workspaces/current', () => ({
	currentWorkspace: () => ({ id: 'default' }),
}));

import { generateHook } from '../../../../src/main/tasks/tasks_hook_generate';
import { closeHooks } from '../../../../src/main/tasks/tasks_hook_close';
import { hookDigest } from '../../../../src/main/tasks/tasks_hook_digest';
import { hookRun } from '../../../../src/main/tasks/tasks_hook_run';
import { serveHooks } from '../../../../src/main/tasks/tasks_hook_serve';
import { hooks } from '../../../../src/main/tasks/tasks_hook_state';
import { MAX_RUNNING_TASKS } from '../../../../src/main/tasks/tasks_limits';
import { running, setTaskRunner } from '../../../../src/main/tasks/tasks_module_state';

const runner = jest.fn();
const month = new Date().toISOString().slice(0, 7);

function schedule(overrides: Partial<TaskSchedule> = {}): TaskSchedule {
	return {
		id: 's1',
		name: 'Hooked',
		prompt: 'check',
		sessionIds: [],
		createdAt: '2026-12-01T00:00:00.000Z',
		updatedAt: '2026-12-01T00:00:00.000Z',
		...overrides,
	};
}

async function send(token = 'secret'): Promise<{ status: number; retryAfter?: string; body: string }> {
	const port = await serveHooks(hookRun);
	return new Promise((resolve, reject) => {
		const request = http.request(
			{
				host: '127.0.0.1',
				port,
				method: 'POST',
				path: '/hook/s1',
				headers: { host: `127.0.0.1:${port}`, authorization: `Bearer ${token}`, 'content-type': 'text/plain' },
			},
			(response) => {
				let body = '';
				response.on('data', (chunk) => (body += chunk));
				response.on('end', () =>
					resolve({ status: response.statusCode ?? 0, retryAfter: response.headers['retry-after'], body })
				);
			}
		);
		request.on('error', reject);
		request.end('new order');
	});
}

async function settled(): Promise<void> {
	while (running.size > 0) await new Promise((resolve) => setImmediate(resolve));
}

beforeEach(() => {
	state = { schedules: [schedule()] };
	runner.mockReset().mockResolvedValue({});
	setTaskRunner(runner);
	hooks.set('s1', hookDigest('secret'));
	jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
	running.clear();
	setTaskRunner(undefined);
	closeHooks();
	jest.restoreAllMocks();
});

it('answers 202 for a request it starts, and starts exactly one run with the body', async () => {
	expect(await send()).toMatchObject({ status: 202, body: '' });
	await settled();
	expect(runner).toHaveBeenCalledTimes(1);
	expect(runner.mock.calls[0][0].prompt).toContain('new order');
	expect(state.schedules[0].runs).toHaveLength(1);
	expect(state.schedules[0].runs?.[0]).toMatchObject({ trigger: 'webhook' });

	expect((await send()).status).toBe(429);
	expect(runner).toHaveBeenCalledTimes(1);
});

it('answers 503 and starts nothing while no runner is registered', async () => {
	setTaskRunner(undefined);
	const answer = await send();
	expect(answer.status).toBe(503);
	expect(JSON.parse(answer.body)).toEqual({ reason: 'unavailable' });
	expect(running.size).toBe(0);
	expect(state.schedules[0].lastRun).toBeUndefined();
});

it('answers 429 with Retry-After and starts nothing while the most tasks allowed are running', async () => {
	for (let index = 0; index < MAX_RUNNING_TASKS; index += 1) running.set(`other-${index}`, new AbortController());
	const answer = await send();
	expect(answer.status).toBe(429);
	expect(answer.retryAfter).toBe('60');
	expect(JSON.parse(answer.body)).toEqual({ reason: 'capacity' });
	expect(running.has('s1')).toBe(false);
	expect(runner).not.toHaveBeenCalled();
	expect(state.schedules[0].lastRun).toBeUndefined();
});

it.each([
	{ month, tokens: 0, costMicros: 5, unknownCalls: 0 },
	{ month, tokens: 0, costMicros: 0, unknownCalls: 1 },
])('answers 429 until next month and starts nothing while the monthly cost ceiling holds the task', async (spend) => {
	state = { schedules: [schedule({ ceilings: { monthMicros: 5 }, spend })] };
	const answer = await send();
	expect(answer.status).toBe(429);
	expect(Number(answer.retryAfter)).toBeGreaterThan(0);
	expect(Number(answer.retryAfter)).toBeLessThanOrEqual(31 * 24 * 3600);
	expect(JSON.parse(answer.body)).toEqual({ reason: 'held' });
	expect(running.size).toBe(0);
	expect(runner).not.toHaveBeenCalled();
	expect(state.schedules[0].lastRun).toBeUndefined();
});

it('answers 409 and starts nothing when the queue of the task is empty', async () => {
	state = { schedules: [schedule({ queue: { items: [], dead: [] } })] };
	const answer = await send();
	expect(answer.status).toBe(409);
	expect(JSON.parse(answer.body)).toEqual({ reason: 'empty' });
	expect(running.size).toBe(0);
	expect(runner).not.toHaveBeenCalled();
	expect(state.schedules[0].lastRun).toBeUndefined();
});

it('starts nothing for a task that is deleted while the address still answers', async () => {
	state = { schedules: [] };
	expect((await send()).status).toBe(404);
	expect(runner).not.toHaveBeenCalled();
});

it('takes only the newest token after the address was made again', async () => {
	const { token: old } = await generateHook('s1');
	const { token } = await generateHook('s1');
	expect(token).not.toBe(old);
	expect((await send(old)).status).toBe(401);
	expect(runner).not.toHaveBeenCalled();
	expect((await send(token)).status).toBe(202);
	await settled();
	expect(runner).toHaveBeenCalledTimes(1);
});

it('opens no address for a task that waits for approval', async () => {
	closeHooks();
	state = { schedules: [schedule({ pending: true })] };
	expect(await generateHook('s1')).toEqual({ token: expect.any(String) });
	expect(hooks.size).toBe(0);
});
