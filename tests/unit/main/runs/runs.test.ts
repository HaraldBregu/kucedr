import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import fsPromises from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = mkdtempSync(path.join(tmpdir(), 'kucedr-run-history-'));
const mockEmit = jest.fn();

jest.mock('../../../../src/main/shared/user_data_location', () => ({
	userDataLocation: () => root,
}));
jest.mock('../../../../src/main/events/emit', () => ({ emit: mockEmit }));
jest.mock('../../../../src/main/events/flush', () => ({ flushOutput: jest.fn() }));

type Runs = typeof import('../../../../src/main/runs') & typeof import('../../../../src/main/runs/move');

const folder = path.join(root, 'logs', 'runs');

function load(keyAvailable = (): boolean => true): Runs {
	let runs: Runs | undefined;
	jest.isolateModules(() => {
		jest.requireActual<typeof import('electron')>('electron').safeStorage.isEncryptionAvailable = keyAvailable;
		runs = { ...jest.requireActual<Runs>('../../../../src/main/runs'), ...jest.requireActual<Runs>('../../../../src/main/runs/move') };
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
const outputs = (): string[] => readdirSync(path.join(root, 'sandbox')).sort();
const left = async (...names: string[]): Promise<void> => {
	for (const end = Date.now() + 3_000; outputs().join() !== names.join() && Date.now() < end; ) await new Promise((resolve) => setImmediate(resolve));
	expect(outputs()).toEqual(names);
};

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

	it('removes everything a deleted chat ran and leaves other chats alone', async () => {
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
		await left('bash-a-1.txt', 'bash-b-1.log');
		expect(mockEmit.mock.calls).toEqual([['script.exited', 'script/open', expect.objectContaining({ signal: 'SIGTERM' })]]);
		runs.finishRun('open', 0, null);
		expect(readdirSync(folder).sort()).toEqual(['other.log', 'runs.json']);
		expect(states(load())).toEqual(['other done']);
	});

	it('takes the commands of a moved chat along, also for the next start, and no others', () => {
		const runs = load();
		for (const [id, chat] of [['mine', 'a'], ['other', 'b']]) {
			start(runs, id, undefined, chat);
			runs.finishRun(id, 0, null);
		}
		runs.moveRuns('a', 'elsewhere');
		for (const of of [runs, load()]) expect(Object.fromEntries(of.listRuns().map(({ id, workspaceId }) => [id, workspaceId]))).toEqual({ mine: 'elsewhere', other: 'w' });
	});

	it('does not clear outputs through a linked folder', () => {
		const other = path.join(root, 'elsewhere');
		mkdirSync(other, { recursive: true });
		writeFileSync(path.join(other, 'bash-a-1.log'), 'kept');
		symlinkSync(other, path.join(root, 'sandbox'), 'junction');
		const rm = jest.spyOn(fsPromises, 'rm');

		load().removeOutputs();

		expect(rm).not.toHaveBeenCalled();
		expect(existsSync(path.join(other, 'bash-a-1.log'))).toBe(true);
	});

	it('removes at the start all that commands left, but nothing a link there leads to', async () => {
		const other = path.join(root, 'elsewhere');
		for (const name of [other, path.join(root, 'sandbox', 'cache')]) mkdirSync(name, { recursive: true });
		writeFileSync(path.join(other, 'mine.txt'), 'kept');
		for (const name of ['bash-a-1.log', 'key.pem', path.join('cache', 'x')]) writeFileSync(path.join(root, 'sandbox', name), 'x');
		symlinkSync(other, path.join(root, 'sandbox', 'link'), 'junction');

		load().removeOutputs();

		await left();
		expect(readdirSync(other)).toEqual(['mine.txt']);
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
		const [aside] = readdirSync(folder).filter((name) => name.startsWith('runs.json.damaged-'));
		expect(readFileSync(path.join(folder, aside), 'utf8')).toBe('[{"id":');
	});

	it('saves nothing over a history it cannot read without the key, and reads it once the key is back', () => {
		mkdirSync(path.join(root, 'settings'), { recursive: true });
		const key = Buffer.from(Buffer.alloc(32, 7).toString('base64')).toString('base64');
		writeFileSync(path.join(root, 'settings', 'vault.json'), JSON.stringify({ enabled: true, key }));
		const before = load();
		start(before, 'good');
		before.finishRun('good', 0, null);
		const saved = readFileSync(path.join(folder, 'runs.json'));
		expect(saved.toString('latin1')).not.toContain('npm run dev');
		let available = false;
		const runs = load(() => available);

		expect(runs.listRuns()).toEqual([]);
		runs.forgetRuns('b');
		available = true;
		expect(states(runs)).toEqual(['good done']);
		expect(readdirSync(folder).sort()).toEqual(['good.log', 'runs.json']);
		expect(readFileSync(path.join(folder, 'runs.json'))).toEqual(saved);
	});
});
