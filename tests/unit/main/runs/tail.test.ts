import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = mkdtempSync(path.join(tmpdir(), 'kucedr-runs-'));

jest.mock('../../../../src/main/shared/user_data_location', () => ({
	userDataLocation: () => root,
}));
jest.mock('../../../../src/main/events/emit', () => ({ emit: jest.fn() }));
jest.mock('../../../../src/main/events/flush', () => ({ flushOutput: jest.fn() }));

type Runs = typeof import('../../../../src/main/runs');

const logFile = (id: string): string => path.join(root, 'logs', 'runs', `${id}.log`);

function load(): Runs {
	let runs: Runs | undefined;
	jest.isolateModules(() => {
		runs = require('../../../../src/main/runs');
	});
	return runs!;
}

function start(runs: Runs, id: string, output: () => string): void {
	runs.startRun(
		{ id, command: 'tail -f', workdir: root, workspaceId: 'w', chatId: 'c', source: 'interactive', startedAt: new Date().toISOString() },
		{ stop: () => undefined, output }
	);
}

beforeEach(() => {
	jest.useFakeTimers();
	rmSync(root, { recursive: true, force: true });
});

afterEach(() => jest.useRealTimers());

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('run output tail', () => {
	it('saves the tail two seconds after output, however much there is', () => {
		const runs = load();
		let output = 'first';
		start(runs, 'a', () => output);
		runs.noteOutput('a');
		expect(existsSync(logFile('a'))).toBe(false);
		jest.advanceTimersByTime(2_000);
		expect(readFileSync(logFile('a'), 'utf8')).toBe('first');
		output = 'x'.repeat(16_384);
		runs.noteOutput('a');
		expect(readFileSync(logFile('a'), 'utf8')).toBe('first');
		jest.advanceTimersByTime(2_000);
		expect(readFileSync(logFile('a'), 'utf8')).toBe(output);
	});

	it('keeps only the last 200k characters', () => {
		const runs = load();
		const output = `${'a'.repeat(10)}${'b'.repeat(200_000)}`;
		start(runs, 'b', () => output);
		runs.noteOutput('b');
		jest.advanceTimersByTime(2_000);
		expect(readFileSync(logFile('b'), 'utf8')).toBe('b'.repeat(200_000));
	});

	it('keeps the output of a run cut off without a quit', () => {
		const before = load();
		start(before, 'c', () => 'built 3 of 5');
		before.noteOutput('c');
		jest.advanceTimersByTime(2_000);
		const after = load();
		expect(after.listRuns().find((run) => run.id === 'c')?.state).toBe('interrupted');
		expect(after.readRunLog('c')).toBe('built 3 of 5');
	});
});
