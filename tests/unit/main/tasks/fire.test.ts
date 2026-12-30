import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { WorkEvent } from '../../../../src/shared/event_types';
import { eventListeners } from '../../../../src/main/events/state';
import { deleteSchedule, runScheduleNow, setTaskRunner, stopTask, updateSchedule } from '../../../../src/main/tasks';
import { activate } from '../../../../src/main/tasks/tasks_activate';
import { fire } from '../../../../src/main/tasks/tasks_fire';
import { MAX_RUNNING_TASKS } from '../../../../src/main/tasks/tasks_limits';
import { coded, running, waiting } from '../../../../src/main/tasks/tasks_module_state';
import { getTaskState, setTaskState } from '../../../../src/main/tasks/tasks_store';
import type { TaskRunResult, TaskSchedule } from '../../../../src/main/tasks/tasks_types';

const previous = process.env.KUCEDR_E2E_DATA_ROOT;
const open = new Map<string, (result: TaskRunResult) => void>();
const runner = jest.fn();
let base: string;
let events: WorkEvent[];

const listen = (event: WorkEvent): void => void events.push(event);
const stored = (id = 'a'): TaskSchedule => getTaskState().schedules.find((entry) => entry.id === id)!;
const settle = async (): Promise<void> => {
	for (let turn = 0; turn < 10; turn += 1) await new Promise((resolve) => setImmediate(resolve));
};
const finish = async (id = 'a', result: TaskRunResult = {}): Promise<void> => {
	await settle();
	open.get(id)!(result);
	await settle();
};

function schedule(id = 'a', overrides: Partial<TaskSchedule> = {}): TaskSchedule {
	return {
		id,
		name: `Task ${id}`,
		prompt: 'Do it',
		sessionIds: [],
		createdAt: '2026-12-01T00:00:00.000Z',
		updatedAt: '2026-12-01T00:00:00.000Z',
		...overrides,
	};
}

beforeEach(() => {
	base = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-fire-'));
	process.env.KUCEDR_E2E_DATA_ROOT = base;
	events = [];
	eventListeners.add(listen);
	open.clear();
	runner.mockReset().mockImplementation((task: TaskSchedule) => new Promise((resolve) => open.set(task.id, resolve)));
	setTaskRunner(runner);
	for (const level of ['warn', 'error'] as const) jest.spyOn(console, level).mockImplementation(() => undefined);
});

afterEach(async () => {
	eventListeners.delete(listen);
	await stopTask();
	running.clear();
	coded.clear();
	setTaskRunner(undefined);
	jest.restoreAllMocks();
	process.env.KUCEDR_E2E_DATA_ROOT = previous;
	fs.rmSync(base, { recursive: true, force: true });
});

describe('more tasks than may run at once', () => {
	const full = async (): Promise<string[]> => {
		const ids = Array.from({ length: MAX_RUNNING_TASKS }, (_, index) => `busy-${index}`);
		setTaskState({ schedules: [...ids.map((id) => schedule(id)), schedule('a'), schedule('b')] });
		for (const id of ids) expect(fire(id)).toBe('started');
		await settle();
		return ids;
	};

	it('keeps a scheduled run and a file change waiting for the next free place', async () => {
		const [first, second] = await full();
		expect(fire('a', 'files', ['one.txt'])).toBe('capacity');
		expect(fire('a', 'files', ['two.txt', 'one.txt'])).toBe('capacity');
		expect(fire('b')).toBe('capacity');
		expect(runner).toHaveBeenCalledTimes(MAX_RUNNING_TASKS);

		await finish(first);
		expect(running.has('a')).toBe(true);
		expect(running.has('b')).toBe(false);
		expect(runner.mock.calls.at(-1)[0].prompt).toContain(JSON.stringify(['one.txt', 'two.txt']));
		await finish(second);
		expect(running.has('b')).toBe(true);
		expect(waiting.size).toBe(0);
	});

	it('drops a run asked for by hand, by a web request or by a watched page, which come again by themselves', async () => {
		const [first] = await full();
		for (const by of ['manual', 'webhook', 'page'] as const) expect(fire('a', by)).toBe('capacity');
		expect(waiting.size).toBe(0);
		await finish(first);
		expect(running.has('a')).toBe(false);
	});

	it.each(['start', 'task', 'device', 'event'] as const)('keeps a run that starts by "%s" waiting, with what set it off and what led to it', async (by) => {
		const [first] = await full();
		expect(fire('a', by, undefined, undefined, 'The invoices are filed.', ['bot-1'])).toBe('capacity');
		await finish(first);
		expect(running.has('a')).toBe(true);
		expect(runner.mock.calls.at(-1)[0].prompt).toContain('The invoices are filed.');
		expect(events.findLast(({ type }) => type === 'task.started')!.payload).toMatchObject({ chain: ['bot-1', 'a'] });
		await finish('a');
		expect(stored().runs).toMatchObject([{ trigger: by }]);
	});

	it('leaves the tasks on a coding agent places of their own, and they leave the others theirs', async () => {
		const harness = { id: 'claude' };
		const agents = Array.from({ length: MAX_RUNNING_TASKS }, (_, index) => `agent-${index}`);
		const [first] = await full();
		setTaskState({ schedules: [...getTaskState().schedules, ...agents.map((id) => schedule(id, { harness })), schedule('late', { harness })] });
		for (const id of agents) runScheduleNow(id);
		await settle();
		expect(runner).toHaveBeenCalledTimes(2 * MAX_RUNNING_TASKS);
		expect(() => runScheduleNow('late')).toThrow(String(MAX_RUNNING_TASKS));

		expect(fire('late')).toBe('capacity');
		expect(fire('a')).toBe('capacity');
		await finish(agents[0]);
		expect([running.has('late'), running.has('a')]).toEqual([true, false]);
		await finish(first);
		expect(running.has('a')).toBe(true);
	});

	it('runs a task once that starts on a coding agent while a run of it still waits for a place', async () => {
		const [first] = await full();
		fire('a', 'files', ['one.txt']);
		updateSchedule('a', { harness: { id: 'claude' } });
		expect(fire('a', 'files', ['two.txt'])).toBe('started');
		await settle();
		expect(runner.mock.calls.at(-1)[0].prompt).toContain(JSON.stringify(['one.txt', 'two.txt']));
		await finish('a');
		await finish(first);
		expect(runner.mock.calls.filter(([task]) => task.id === 'a')).toHaveLength(1);
		expect(waiting.size).toBe(0);
	});

	it('keeps a waiting run when something else than its start is changed, or when its workspace is armed again', async () => {
		const [first] = await full();
		fire('a');
		updateSchedule('a', { name: 'Renamed', prompt: 'Do it well' });
		activate(stored());
		await finish(first);
		expect(running.has('a')).toBe(true);
		expect(runner.mock.calls.at(-1)[0].prompt).toBe('Do it well');
	});

	it('drops a waiting run when what starts the task is changed', async () => {
		const [first] = await full();
		fire('a');
		updateSchedule('a', { trigger: { kind: 'schedule', cron: '0 9 * * *' } });
		await finish(first);
		expect(running.has('a')).toBe(false);
	});

	it('starts no waiting task that was deleted or has to be approved again meanwhile', async () => {
		const [first] = await full();
		fire('a');
		fire('b');
		updateSchedule('a', { prompt: 'Something else', pending: true });
		deleteSchedule('b');
		await finish(first);
		expect(running.has('a')).toBe(false);
		expect(running.has('b')).toBe(false);
	});
});

describe('a run', () => {
	it('starts once at a time and hands the runner what the start brought', async () => {
		setTaskState({ schedules: [schedule('a', { queue: { items: [{ id: 'q', text: 'first item', attempts: 0 }], dead: [] } })] });
		expect(fire('a', 'webhook', undefined, 'order 7', 'the detail')).toBe('started');
		expect(fire('a')).toBe('running');
		await settle();
		const { prompt } = runner.mock.calls[0][0];
		for (const text of ['Do it', 'first item', 'order 7', 'the detail']) expect(prompt).toContain(text);
		expect(stored().prompt).toBe('Do it');
		expect(stored().lastRun!.at).toBeDefined();
		await finish();
		expect(stored().queue!.items).toEqual([]);
	});

	it('is told to the chat the task was made in, with its report or its error', async () => {
		setTaskState({ schedules: [schedule('a', { originChatId: 'chat-1' }), schedule('b')] });
		fire('a');
		await finish('a', { report: 'All filed.' });
		fire('a');
		await finish('a', { error: 'no network' });
		fire('b');
		await finish('b', { report: 'Private to its own page.' });

		const ended = events.filter((event) => event.type === 'task.finished' || event.type === 'task.failed');
		expect(ended.map(({ type, payload }) => ({ type, ...payload }))).toMatchObject([
			{ type: 'task.finished', originChatId: 'chat-1', name: 'Task a', report: 'All filed.' },
			{ type: 'task.failed', originChatId: 'chat-1', error: 'no network' },
			{ type: 'task.finished' },
		]);
		expect(ended[2]!.payload).not.toHaveProperty('report');
	});

	it('is told of in the workspace of its task', async () => {
		setTaskState({ schedules: [schedule('a', { originChatId: 'chat-1', workspaceId: 'case' })] });
		fire('a');
		await finish();
		const told = events.filter(({ type }) => type.startsWith('task.'));
		expect(told.map(({ type, payload }) => [type, 'workspaceId' in payload && payload.workspaceId])).toEqual([
			['task.started', 'case'],
			['task.finished', 'case'],
		]);
	});

	it('of a task that proposes keeps its changes for the review', async () => {
		fs.mkdirSync(path.join(base, 'workspace'));
		const id = randomUUID();
		setTaskState({ schedules: [schedule(id, { propose: true })] });
		runner.mockImplementation(async (_task, _signal, options) => {
			fs.writeFileSync(path.join(options.files, 'new.txt'), 'by the task');
			return {};
		});
		fire(id);
		for (const end = Date.now() + 3_000; running.has(id) && Date.now() < end; ) await settle();
		expect(stored(id).runs![0]!.proposal).toMatchObject({ state: 'pending', files: [{ path: 'new.txt', status: 'added' }] });
		expect(fs.existsSync(path.join(base, 'workspace', 'new.txt'))).toBe(false);
	});

	it('is remembered with its own chat, 20 of them at most, the newest first', async () => {
		const runs = Array.from({ length: 20 }, (_, index) => ({ at: `2026-12-01T00:00:${19 - index}.000Z`, durationMs: index }));
		setTaskState({ schedules: [schedule('a', { runs, sessionIds: ['old'] })] });
		fire('a');
		await settle();
		setTaskState({ schedules: [{ ...stored(), sessionIds: ['old', 'new'] }] });
		await finish();
		expect(stored().runs).toHaveLength(20);
		expect(stored().runs![0]).toMatchObject({ sessionId: 'new', trigger: 'schedule', read: false });
		expect(stored().runs![19]!.durationMs).toBe(18);

		fire('a');
		await finish();
		expect(stored().runs![0]).not.toHaveProperty('sessionId');
	});

	it('that fails with an item left to try again counts as no failure of the task', async () => {
		setTaskState({ schedules: [schedule('a', { queue: { items: [{ id: 'q', text: 'one', attempts: 0 }], dead: [], retries: 1 } })] });
		fire('a');
		await finish('a', { error: 'busy' });
		expect(stored()).toMatchObject({ failures: 0, queue: { items: [{ attempts: 1, error: 'busy' }] } });
		fire('a');
		await finish('a', { error: 'busy' });
		expect(stored()).toMatchObject({ failures: 1, queue: { items: [], dead: [{ id: 'q', attempts: 2 }] } });
	});

	it('that reached a monthly ceiling the user raised meanwhile does not hold the task', async () => {
		setTaskState({ schedules: [schedule('a', { ceilings: { monthMicros: 10 } }), schedule('b', { ceilings: { monthMicros: 10 } })] });
		const result = { error: 'The run stopped.', stopped: 'month' as const, usage: { tokens: 1, costMicros: 5, unknownCalls: 0 } };
		fire('a');
		await settle();
		updateSchedule('a', { ceilings: { monthMicros: 100 } });
		await finish('a', result);
		expect(stored().runs![0]).not.toHaveProperty('stopped');
		expect(fire('a')).toBe('started');

		fire('b');
		await finish('b', result);
		expect(fire('b')).toBe('held');
	});

	it('of a task deleted meanwhile leaves nothing behind', async () => {
		setTaskState({ schedules: [schedule('a')] });
		fire('a');
		await settle();
		deleteSchedule('a');
		expect(runner.mock.calls[0][1].aborted).toBe(true);
		await finish('a', { cancelled: true });
		expect(getTaskState().schedules).toEqual([]);
		expect(running.size).toBe(0);
		expect(fire('a')).toBe('missing');
	});
});
