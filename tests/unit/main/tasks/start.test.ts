import { EventEmitter } from 'node:events';
import cron from 'node-cron';
import { approveSchedule, initTask, setTaskRunner, startTask, stopTask, updateSchedule } from '../../../../src/main/tasks';
import { missed } from '../../../../src/main/tasks/tasks_missed';
import { running, setTaskEnabled, tasks } from '../../../../src/main/tasks/tasks_module_state';
import { getTaskState, setTaskState } from '../../../../src/main/tasks/tasks_store';
import type { TaskSchedule } from '../../../../src/main/tasks/tasks_types';

const runner = jest.fn();
const now = new Date(2026, 11, 30, 10, 0, 0);
const at = (day: number, hour: number, minute = 0): string => new Date(2026, 11, day, hour, minute).toISOString();
const ran = (): string[] => runner.mock.calls.map(([task]) => task.id);
const settle = async (): Promise<void> => {
	for (let turn = 0; turn < 20; turn += 1) await jest.advanceTimersByTimeAsync(0);
};

function schedule(id: string, overrides: Partial<TaskSchedule> = {}): TaskSchedule {
	return {
		id,
		name: id,
		prompt: 'Do it',
		sessionIds: [],
		cronExpression: '0 9 * * *',
		catchUp: true,
		createdAt: at(28, 12),
		updatedAt: at(28, 12),
		...overrides,
	};
}

beforeEach(() => {
	jest.useFakeTimers({ now });
	runner.mockReset().mockResolvedValue({});
	setTaskRunner(runner);
	for (const level of ['info', 'warn'] as const) jest.spyOn(console, level).mockImplementation(() => undefined);
});

afterEach(async () => {
	await stopTask();
	for (const task of cron.getTasks().values()) void task.destroy();
	running.clear();
	setTaskRunner(undefined);
	setTaskEnabled(true);
	setTaskState({ schedules: [] });
	jest.useRealTimers();
	jest.restoreAllMocks();
});

describe('starting the app', () => {
	it('runs a missed task once and leaves out what was not missed or may not run', async () => {
		setTaskState({
			schedules: [
				schedule('missed'),
				schedule('ran-already', { lastRun: { at: at(30, 9) } }),
				schedule('changed-since', { updatedAt: at(30, 9, 30) }),
				schedule('not-caught-up', { catchUp: false }),
				schedule('waits-for-approval', { pending: true }),
				schedule('by-hand', { cronExpression: undefined }),
				schedule('too-often', { cronExpression: '* * * * *', catchUp: false }),
			],
		});
		await startTask();
		await settle();
		expect(ran()).toEqual(['missed']);
		expect([...tasks.keys()].sort()).toEqual(['changed-since', 'missed', 'not-caught-up', 'ran-already']);

		await stopTask();
		await startTask();
		await settle();
		expect(ran()).toEqual(['missed']);
	});

	it('runs a missed task also when it was edited after the missed time, unless its times or whether it may start were changed', async () => {
		const edits: Record<string, () => void> = {
			renamed: () => void updateSchedule('renamed', { name: 'New name', prompt: 'Do it well', cronExpression: '0 9 * * *' }),
			moved: () => void updateSchedule('moved', { cronExpression: '30 9 * * *' }),
			approved: () => void approveSchedule('approved', at(28, 12)),
		};
		setTaskState({ schedules: [schedule('renamed'), schedule('moved'), schedule('approved', { pending: true })] });
		jest.setSystemTime(new Date(2026, 11, 30, 9, 45));
		for (const edit of Object.values(edits)) edit();
		await stopTask();
		jest.setSystemTime(now);
		await startTask();
		await settle();
		expect(ran()).toEqual(['renamed']);
	});

	it('runs the tasks that start with the app, but none that waits for approval', async () => {
		const start = { cronExpression: undefined, catchUp: undefined, trigger: { kind: 'start' as const } };
		setTaskState({ schedules: [schedule('with-app', start), schedule('pending', { ...start, pending: true })] });
		await startTask();
		await settle();
		expect(ran()).toEqual(['with-app']);
		expect(getTaskState().schedules[0]!.runs).toMatchObject([{ trigger: 'start' }]);
	});

	it('starts nothing while tasks are turned off', async () => {
		setTaskEnabled(false);
		setTaskState({ schedules: [schedule('missed'), schedule('with-app', { trigger: { kind: 'start' } })] });
		await startTask();
		await settle();
		expect(ran()).toEqual([]);
		expect(tasks.size).toBe(0);
	});

	it('keeps tasks turned off that were turned off when the app closed', async () => {
		setTaskState({ enabled: false, schedules: [schedule('with-app', { trigger: { kind: 'start' } })] });
		initTask();
		await startTask();
		await settle();
		expect(ran()).toEqual([]);
		setTaskState({ enabled: true, schedules: [] });
	});

	it('clears a timer whose task is gone', async () => {
		const orphan = cron.schedule('0 9 * * *', () => undefined, { name: 'tasks:gone' });
		const foreign = cron.schedule('0 9 * * *', () => undefined, { name: 'backup' });
		setTaskState({ schedules: [] });
		await startTask();
		const left = [...cron.getTasks().values()].map((task) => task.name);
		expect(left).toContain('backup');
		expect(left).not.toContain('tasks:gone');
		void orphan.destroy();
		void foreign.destroy();
	});
});

describe('a time that passed while the computer slept', () => {
	async function slept(catchUp: boolean): Promise<EventEmitter> {
		const timer = Object.assign(new EventEmitter(), { destroy: jest.fn(), getNextRun: () => null });
		jest.spyOn(cron, 'schedule').mockImplementation(((_expression: string, run: () => void) => {
			timer.on('due', run);
			return timer;
		}) as never);
		setTaskState({ schedules: [schedule('task-1', { catchUp, updatedAt: at(30, 9, 30) })] });
		await startTask();
		return timer;
	}

	it('starts the task once, a minute after the computer woke', async () => {
		const timer = await slept(true);
		timer.emit('execution:missed');
		await jest.advanceTimersByTimeAsync(30_000);
		timer.emit('execution:missed');
		await jest.advanceTimersByTimeAsync(59_000);
		expect(ran()).toEqual([]);
		await jest.advanceTimersByTimeAsync(1_000);
		await settle();
		expect(ran()).toEqual(['task-1']);
		await jest.advanceTimersByTimeAsync(10 * 60_000);
		expect(ran()).toEqual(['task-1']);
	});

	it('is dropped when the next time comes first, or the task is stopped', async () => {
		const timer = await slept(true);
		timer.emit('execution:missed');
		timer.emit('due');
		await jest.advanceTimersByTimeAsync(2 * 60_000);
		await settle();
		expect(ran()).toEqual(['task-1']);

		timer.emit('execution:missed');
		await stopTask();
		await jest.advanceTimersByTimeAsync(2 * 60_000);
		await settle();
		expect(ran()).toEqual(['task-1']);
	});

	it('is not caught up by a task set not to', async () => {
		const timer = await slept(false);
		timer.emit('execution:missed');
		await jest.advanceTimersByTimeAsync(10 * 60_000);
		expect(ran()).toEqual([]);
	});
});

describe('missed', () => {
	const time = (day: number, hour: number, minute = 0): Date => new Date(2026, 11, day, hour, minute);

	it.each([
		['0 9 * * *', time(30, 8), true],
		['0 9 * * *', time(30, 9), false],
		['0 9 * * *', time(29, 9, 1), true],
		['0 10 * * *', time(29, 11), false],
		['30 9 * * 2', time(30, 8), false],
		['30 9 * * 2', time(28, 8), true],
		['0 9 1 * *', time(2, 8), false],
		['0 9 1 12 *', time(1, 8), true],
		['0 9 * 11 *', time(1, 8), false],
	])('tells for %s since %s: %s', (expression, since, expected) => {
		expect(missed(expression, since, now)).toBe(expected);
	});

	it('looks back at most 31 days', () => {
		expect(missed('0 9 29 11 *', new Date(2026, 9, 1), now)).toBe(false);
		expect(missed('0 9 30 11 *', new Date(2026, 9, 1), now)).toBe(true);
	});

	it('takes L as the last day of the month', () => {
		const january = new Date(2027, 0, 2, 10);
		expect(missed('0 9 L * *', new Date(2026, 11, 31, 8), january)).toBe(true);
		expect(missed('0 9 L * *', new Date(2026, 11, 31, 9), january)).toBe(false);
	});
});
