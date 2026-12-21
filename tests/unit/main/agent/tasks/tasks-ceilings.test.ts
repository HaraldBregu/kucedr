import type { PersistedTaskState, TaskRunResult, TaskSchedule } from '../../../../../src/main/tasks/tasks_types';

let state: PersistedTaskState;
const emit = jest.fn();

jest.mock('../../../../../src/main/tasks/tasks_store', () => ({
	getTaskState: () => JSON.parse(JSON.stringify(state)),
	setTaskState: (next: PersistedTaskState) => {
		state = next;
	},
}));
jest.mock('../../../../../src/main/events/emit', () => ({ emit: (...args: unknown[]) => emit(...args) }));
jest.mock('../../../../../src/main/workspaces/current', () => ({
	currentWorkspace: () => ({ id: 'default' }),
}));

import { allowance } from '../../../../../src/main/tasks/tasks_allowance';
import { charge } from '../../../../../src/main/tasks/tasks_charge';
import { fire } from '../../../../../src/main/tasks/tasks_fire';
import { held } from '../../../../../src/main/tasks/tasks_held';
import { DISARM_AFTER_FAILURES } from '../../../../../src/main/tasks/tasks_limits';
import { running, setTaskRunner } from '../../../../../src/main/tasks/tasks_module_state';
import { normalizeCeilings } from '../../../../../src/main/tasks/tasks_normalize_ceilings';
import { resumeSchedule } from '../../../../../src/main/tasks/tasks_resume_schedule';
import { runScheduleNow } from '../../../../../src/main/tasks/tasks_run_schedule_now';
import { spend } from '../../../../../src/main/tasks/tasks_spend';
import { listStatus } from '../../../../../src/main/tasks/tasks_status';
import { strike } from '../../../../../src/main/tasks/tasks_strike';

const december = new Date('2026-12-31T23:59:59.000Z');
const january = new Date('2027-01-01T00:00:00.000Z');
const free = { tokens: 0, costMicros: 0, unknownCalls: 0 };

function schedule(overrides: Partial<TaskSchedule> = {}): TaskSchedule {
	return {
		id: 's1',
		name: 'Watcher',
		enabled: true,
		prompt: 'check',
		sessionIds: [],
		createdAt: '2026-12-01T00:00:00.000Z',
		updatedAt: '2026-12-01T00:00:00.000Z',
		...overrides,
	};
}

async function run(result: TaskRunResult | Error, start = (): unknown => fire('s1')): Promise<void> {
	setTaskRunner(() => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)));
	start();
	while (running.size > 0) await new Promise((resolve) => setImmediate(resolve));
}

beforeEach(() => {
	state = { schedules: [schedule()] };
	jest.spyOn(console, 'warn').mockImplementation(() => undefined);
	jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
	setTaskRunner(undefined);
	jest.restoreAllMocks();
});

describe('strike', () => {
	it('counts failed runs in a row and starts again after a run that worked', () => {
		expect(strike(undefined, true)).toBe(1);
		expect(strike(2, true)).toBe(3);
		expect(strike(2, false)).toBe(0);
	});
});

describe('spend', () => {
	it('keeps the ledger inside its UTC month and starts from zero in the next one', () => {
		const ledger = { month: '2026-12', tokens: 900, costMicros: 40, unknownCalls: 1 };
		expect(spend({ spend: ledger }, december)).toEqual(ledger);
		expect(spend({ spend: ledger }, january)).toEqual({ month: '2027-01', ...free });
		expect(spend({}, december)).toEqual({ month: '2026-12', ...free });
	});
});

describe('charge', () => {
	it('adds a run to the month and drops the month before', () => {
		const ledger = { month: '2026-12', tokens: 900, costMicros: 40, unknownCalls: 0 };
		const usage = { tokens: 100, costMicros: 10, unknownCalls: 2 };
		expect(charge({ spend: ledger }, usage, december)).toEqual({
			month: '2026-12',
			tokens: 1000,
			costMicros: 50,
			unknownCalls: 2,
		});
		expect(charge({ spend: ledger }, usage, january)).toEqual({ month: '2027-01', ...usage });
	});

	it('counts a run whose usage could not be read as a call of unknown cost', () => {
		expect(charge({}, undefined, december)).toEqual({
			month: '2026-12',
			tokens: 0,
			costMicros: 0,
			unknownCalls: 1,
		});
	});
});

describe('held', () => {
	const ceilings = { monthMicros: 1_000_000 };
	const ledger = (costMicros: number, unknownCalls = 0) => ({
		spend: { month: '2026-12', tokens: 5, costMicros, unknownCalls },
	});

	it('holds nothing without a monthly ceiling', () => {
		expect(held(ledger(9_000_000, 3), december)).toBeUndefined();
		expect(held({ ceilings: { runTokens: 10 }, ...ledger(9_000_000, 3) }, december)).toBeUndefined();
	});

	it('holds the next run once the month reached the ceiling', () => {
		expect(held({ ceilings, ...ledger(999_999) }, december)).toBeUndefined();
		expect(held({ ceilings, ...ledger(1_000_000) }, december)).toBe('month');
	});

	it('never takes an unknown cost as under the ceiling', () => {
		expect(held({ ceilings, ...ledger(0, 1) }, december)).toBe('unknown');
		expect(held({ ceilings, ...ledger(2_000_000, 1) }, december)).toBe('unknown');
	});

	it('lets the task run again when the month changes', () => {
		expect(held({ ceilings, ...ledger(2_000_000, 1) }, january)).toBeUndefined();
	});
});

describe('allowance', () => {
	const ledger = { month: '2026-12', tokens: 5, costMicros: 700, unknownCalls: 0 };

	it('leaves what the month has not spent and counts nothing from the month before', () => {
		expect(allowance({ spend: ledger }, december)).toBeUndefined();
		expect(allowance({ ceilings: { monthMicros: 1_000 }, spend: ledger }, december)).toBe(300);
		expect(allowance({ ceilings: { monthMicros: 1_000 }, spend: ledger }, january)).toBe(1_000);
	});

	it('holds the task for the rest of the month after a run the ceiling stopped', () => {
		const stopped = {
			ceilings: { monthMicros: 1_000 },
			spend: ledger,
			runs: [{ at: '2026-12-31T23:00:00.000Z', stopped: 'month' as const }],
		};
		expect(held(stopped, december)).toBe('month');
		expect(held(stopped, january)).toBeUndefined();
	});
});

describe('normalizeCeilings', () => {
	it('keeps positive whole numbers and drops everything else', () => {
		expect(normalizeCeilings({ runTokens: 50_000, monthMicros: 2_000_000 })).toEqual({
			runTokens: 50_000,
			monthMicros: 2_000_000,
		});
		expect(normalizeCeilings({})).toEqual({});
	});

	it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '5'])('rejects %p', (value) => {
		expect(() => normalizeCeilings({ runTokens: value as number })).toThrow('ceilings are invalid');
		expect(() => normalizeCeilings({ monthMicros: value as number })).toThrow('ceilings are invalid');
	});
});

describe('fire', () => {
	it('pauses the schedule after three failed runs in a row and keeps it paused', async () => {
		for (let count = 1; count < DISARM_AFTER_FAILURES; count += 1) {
			await run(new Error('no network'));
			expect(state.schedules[0]).toMatchObject({ enabled: true, failures: count });
		}
		await run({ error: 'no network', usage: free });
		expect(state.schedules[0]).toMatchObject({ enabled: false, failures: DISARM_AFTER_FAILURES });
		expect(listStatus()[0]).toMatchObject({ disarmed: true });

		resumeSchedule('s1');
		expect(state.schedules[0]).toMatchObject({ enabled: true, failures: 0 });
		expect(listStatus()[0]).toMatchObject({ disarmed: false });
	});

	it('starts the count again after a run that worked', async () => {
		await run(new Error('no network'));
		await run(new Error('no network'));
		await run({ usage: free });
		await run(new Error('no network'));
		expect(state.schedules[0]).toMatchObject({ enabled: true, failures: 1 });
	});

	it('records what a run used, why it stopped and how it started, unread', async () => {
		const usage = { tokens: 1200, costMicros: 300, unknownCalls: 0 };
		await run({ error: 'The run stopped at its ceiling of 1000 tokens.', stopped: 'tokens', usage }, () =>
			runScheduleNow('s1')
		);
		expect(state.schedules[0].runs?.[0]).toMatchObject({
			error: 'The run stopped at its ceiling of 1000 tokens.',
			stopped: 'tokens',
			trigger: 'manual',
			usage,
			read: false,
		});
		expect(state.schedules[0].spend).toMatchObject({ tokens: 1200, costMicros: 300, unknownCalls: 0 });
	});

	it('does not start a run the monthly ceiling holds', async () => {
		const month = new Date().toISOString().slice(0, 7);
		const runner = jest.fn();
		for (const ledger of [
			{ month, tokens: 0, costMicros: 5, unknownCalls: 0 },
			{ month, tokens: 0, costMicros: 0, unknownCalls: 1 },
		]) {
			state = { schedules: [schedule({ ceilings: { monthMicros: 5 }, spend: ledger })] };
			setTaskRunner(runner);
			fire('s1');
			expect(() => runScheduleNow('s1')).toThrow('monthly cost ceiling');
		}
		expect(runner).not.toHaveBeenCalled();
		expect(running.size).toBe(0);
		expect(listStatus().map((task) => task.held)).toEqual(['unknown']);
	});

	it('makes the month unknown when a run fails without reporting its usage', async () => {
		state = { schedules: [schedule({ ceilings: { monthMicros: 5 } })] };
		await run(new Error('crashed'));
		expect(state.schedules[0].spend).toMatchObject({ costMicros: 0, unknownCalls: 1 });
		expect(held(state.schedules[0])).toBe('unknown');
	});
});
