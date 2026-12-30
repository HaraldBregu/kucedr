import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = mkdtempSync(path.join(tmpdir(), 'kucedr-run-history-'));
const mockEmit = jest.fn();

jest.mock('../../../../src/main/shared/user_data_location', () => ({
	userDataLocation: () => root,
}));
jest.mock('../../../../src/main/events/emit', () => ({ emit: mockEmit }));
jest.mock('../../../../src/main/events/flush', () => ({ flushOutput: jest.fn() }));

type Runs = typeof import('../../../../src/main/runs');

const folder = path.join(root, 'logs', 'runs');

function load(): Runs {
	let runs: Runs | undefined;
	jest.isolateModules(() => {
		runs = jest.requireActual<Runs>('../../../../src/main/runs');
	});
	return runs!;
}

function start(runs: Runs, id: string, output = `output of ${id}`, chatId = 'c'): jest.Mock {
	const stop = jest.fn();
	runs.startRun(
		{ id, command: 'npm run dev', workdir: root, workspaceId: 'w', chatId, source: 'interactive', startedAt: new Date().toISOString() },
		{ stop, output: () => output }
	);
	return stop;
}

const states = (runs: Runs): string[] => runs.listRuns().map(({ id, state }) => `${id} ${state}`);

beforeEach(() => {
	rmSync(root, { recursive: true, force: true });
	jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('commands in the background', () => {
	it('keeps how a command ended and what it printed for the next start', () => {
		const runs = load();
		start(runs, 'good');
		start(runs, 'bad');
		start(runs, 'killed');
		runs.finishRun('good', 0, null);
		runs.finishRun('bad', 2, null);
		runs.finishRun('killed', null, 'SIGKILL');

		const next = load();

		expect(states(next)).toEqual(['killed failed', 'bad failed', 'good done']);
		expect(next.listRuns()[0]).toMatchObject({ signal: 'SIGKILL' });
		expect(next.listRuns()[1]).toMatchObject({ exitCode: 2 });
		expect(next.readRunLog('good')).toBe('output of good');
		expect(mockEmit).toHaveBeenCalledWith('script.exited', 'script/bad', expect.objectContaining({ exitCode: 2 }));
	});

	it('marks what quitting cuts off as interrupted and keeps its output', () => {
		const runs = load();
		start(runs, 'server');
		runs.interruptRuns();
		mockEmit.mockClear();
		runs.finishRun('server', 0, null);

		expect(states(runs)).toEqual(['server interrupted']);
		expect(mockEmit).not.toHaveBeenCalled();
		expect(states(load())).toEqual(['server interrupted']);
		expect(load().readRunLog('server')).toBe('output of server');
	});

	it('shows no command as running after a crash', () => {
		start(load(), 'server');

		const next = load();

		expect(states(next)).toEqual(['server interrupted']);
		expect(next.stopRun('server')).toBe(false);
	});

	it('stops only a command that still runs', () => {
		const runs = load();
		const stop = start(runs, 'server');

		expect(runs.stopRun('server')).toBe(true);
		expect(stop).toHaveBeenCalledTimes(1);
		runs.finishRun('server', null, 'SIGTERM');
		expect(runs.stopRun('server')).toBe(false);
		expect(runs.stopRun('unknown')).toBe(false);
	});

	it('reads the output only of commands it knows', () => {
		const runs = load();
		start(runs, 'server');
		writeFileSync(path.join(root, 'secret.log'), 'secret');
		writeFileSync(path.join(folder, 'other.log'), 'other');

		expect(runs.readRunLog('server')).toBe('output of server');
		expect(runs.readRunLog('../../secret')).toBe('');
		expect(runs.readRunLog('other')).toBe('');
	});

	it('removes everything a deleted chat ran and leaves other chats alone', () => {
		const runs = load();
		start(runs, 'mine', 'private', 'a');
		runs.finishRun('mine', 0, null);
		start(runs, 'open', 'private', 'a');
		start(runs, 'other', 'kept', 'b');
		runs.finishRun('other', 0, null);
		mkdirSync(path.join(root, 'sandbox'));
		for (const name of ['bash-a-1.log', 'bash-b-1.log', 'bash-a-1.txt']) writeFileSync(path.join(root, 'sandbox', name), 'x');
		mockEmit.mockClear();

		runs.forgetRuns('a');

		expect(states(runs)).toEqual(['other done']);
		expect(readdirSync(folder).sort()).toEqual(['other.log', 'runs.json']);
		expect(readdirSync(path.join(root, 'sandbox')).sort()).toEqual(['bash-a-1.txt', 'bash-b-1.log']);
		expect(mockEmit.mock.calls).toEqual([['script.exited', 'script/open', expect.objectContaining({ signal: 'SIGTERM' })]]);
		runs.finishRun('open', 0, null);
		expect(readdirSync(folder).sort()).toEqual(['other.log', 'runs.json']);
	});

	it('does not clear outputs through a linked folder', () => {
		const other = path.join(root, 'elsewhere');
		mkdirSync(other, { recursive: true });
		writeFileSync(path.join(other, 'bash-a-1.log'), 'kept');
		symlinkSync(other, path.join(root, 'sandbox'), 'junction');

		load().removeOutputs();

		expect(existsSync(path.join(other, 'bash-a-1.log'))).toBe(true);
	});

	it('keeps the last hundred ended commands and every open one', () => {
		const runs = load();
		start(runs, 'open');
		for (let index = 0; index < 102; index += 1) {
			start(runs, `r${index}`);
			runs.finishRun(`r${index}`, 0, null);
		}

		const ids = runs.listRuns().map(({ id }) => id);

		expect(ids).toHaveLength(101);
		expect(ids).toContain('open');
		expect(ids).not.toContain('r1');
		expect(ids).toContain('r2');
		expect(existsSync(path.join(folder, 'r1.log'))).toBe(false);
		expect(existsSync(path.join(folder, 'r2.log'))).toBe(true);
	});

	it('starts with an empty history when the file is damaged', () => {
		mkdirSync(folder, { recursive: true });
		writeFileSync(path.join(folder, 'runs.json'), '[{"id":');
		const runs = load();

		expect(runs.listRuns()).toEqual([]);
		start(runs, 'a');
		runs.finishRun('a', 0, null);
		expect(JSON.parse(readFileSync(path.join(folder, 'runs.json'), 'utf8'))).toHaveLength(1);
	});
});
