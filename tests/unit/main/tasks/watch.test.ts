import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { deleteSchedule, setTaskRunner, stopTask, updateSchedule } from '../../../../src/main/tasks';
import { activate } from '../../../../src/main/tasks/tasks_activate';
import { running, watchers } from '../../../../src/main/tasks/tasks_module_state';
import { getTaskState, setTaskState } from '../../../../src/main/tasks/tasks_store';
import type { TaskFileTrigger, TaskSchedule } from '../../../../src/main/tasks/tasks_types';
import { workspacesFile } from '../../../../src/main/workspaces/file';

const caseId = '11111111-1111-4111-8111-111111111111';
const previous = process.env.KUCEDR_E2E_DATA_ROOT;
const runner = jest.fn();
let base: string;
let watched: { folder: string; change: (file: string | null) => void; watcher: EventEmitter & { close: jest.Mock } }[];

const prompts = (): string[] => runner.mock.calls.map(([task]) => task.prompt);
const settle = async (): Promise<void> => {
	for (let turn = 0; turn < 20; turn += 1) await jest.advanceTimersByTimeAsync(0);
};
const pass = async (ms: number): Promise<void> => {
	await jest.advanceTimersByTimeAsync(ms);
	await settle();
};

function watch(fileTrigger: TaskFileTrigger, overrides: Partial<TaskSchedule> = {}): (typeof watched)[number] {
	const schedule: TaskSchedule = {
		id: 'task-1',
		name: 'Filing',
		prompt: 'File it',
		sessionIds: [],
		fileTrigger,
		createdAt: '2026-12-01T00:00:00.000Z',
		updatedAt: '2026-12-01T00:00:00.000Z',
		...overrides,
	};
	setTaskState({ schedules: [schedule] });
	activate(schedule);
	return watched.at(-1)!;
}

beforeEach(() => {
	jest.useFakeTimers({ now: new Date('2026-12-30T10:00:00.000Z') });
	base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-watch-')));
	process.env.KUCEDR_E2E_DATA_ROOT = path.join(base, 'data');
	fs.mkdirSync(path.join(base, 'data', 'workspace', 'inbox'), { recursive: true });
	fs.mkdirSync(path.join(base, 'case', 'private'), { recursive: true });
	fs.mkdirSync(path.dirname(workspacesFile()), { recursive: true });
	fs.writeFileSync(
		workspacesFile(),
		JSON.stringify({ workspaces: [{ id: caseId, name: 'Case', folder: path.join(base, 'case'), excluded: ['private'] }] })
	);
	watched = [];
	jest.spyOn(fs, 'watch').mockImplementation(((folder: string, _options: unknown, change: (event: string, file: string | null) => void) => {
		const watcher = Object.assign(new EventEmitter(), { close: jest.fn() });
		watched.push({ folder, change: (file) => change('change', file), watcher });
		return watcher;
	}) as never);
	runner.mockReset().mockResolvedValue({});
	setTaskRunner(runner);
	for (const level of ['info', 'warn', 'error'] as const) jest.spyOn(console, level).mockImplementation(() => undefined);
});

afterEach(async () => {
	await stopTask();
	running.clear();
	setTaskRunner(undefined);
	jest.useRealTimers();
	jest.restoreAllMocks();
	process.env.KUCEDR_E2E_DATA_ROOT = previous;
	fs.rmSync(base, { recursive: true, force: true });
});

it('starts one run once the folder is quiet, with the names of what changed as data', async () => {
	const { folder, change } = watch({ folder: 'inbox' });
	expect(folder).toBe(path.join(base, 'data', 'workspace', 'inbox'));
	change('a.txt');
	await pass(20_000);
	change('b "quoted"\n.txt');
	change('a.txt');
	await pass(29_000);
	expect(runner).not.toHaveBeenCalled();
	await pass(1_000);
	expect(prompts()).toHaveLength(1);
	expect(prompts()[0]).toContain(JSON.stringify(['a.txt', 'b "quoted"\n.txt']));
	expect(getTaskState().schedules[0]!.runs).toMatchObject([{ trigger: 'files' }]);
});

it('names at most 20 files', async () => {
	const { change } = watch({ folder: 'inbox', quietSeconds: 5 });
	for (let index = 0; index < 50; index += 1) change(`${index}.txt`);
	await pass(5_000);
	expect(JSON.parse(prompts()[0]!.split('\n').at(-1)!)).toHaveLength(20);
});

it('waits 5 minutes after the last run, and leaves its own writes out', async () => {
	const { change } = watch({ folder: 'inbox', quietSeconds: 5 });
	let finish = (_result: object): void => undefined;
	runner.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
	change('a.txt');
	await pass(5_000);
	change('written-by-the-task.txt');
	finish({});
	await settle();
	change('written-late-by-the-task.txt');
	await pass(10 * 60_000);
	expect(runner).toHaveBeenCalledTimes(1);

	change('b.txt');
	await pass(5_000);
	expect(prompts()[1]).toContain(JSON.stringify(['b.txt']));
	finish({});
	await settle();
	await pass(3_000);
	change('c.txt');
	await pass(4 * 60_000);
	expect(runner).toHaveBeenCalledTimes(2);
	await pass(60_000);
	expect(runner).toHaveBeenCalledTimes(3);
});

it('tells nothing of a folder the workspace leaves out', async () => {
	const { change } = watch({ folder: '', quietSeconds: 5 }, { workspaceId: caseId });
	change(path.join('private', 'diary.txt'));
	await pass(60_000);
	expect(runner).not.toHaveBeenCalled();
	change('open.txt');
	await pass(5_000);
	expect(prompts()[0]).toContain('open.txt');
	expect(prompts()[0]).not.toContain('diary');
});

it('tells nothing of such a folder when the workspace is reached through a link', async () => {
	fs.symlinkSync(path.join(base, 'case'), path.join(base, 'shortcut'), 'junction');
	fs.writeFileSync(
		workspacesFile(),
		JSON.stringify({ workspaces: [{ id: caseId, name: 'Case', folder: path.join(base, 'shortcut'), excluded: ['private'] }] })
	);
	const { change } = watch({ folder: '', quietSeconds: 5 }, { workspaceId: caseId, folder: path.join(base, 'case') });
	change(path.join('private', 'diary.txt'));
	await pass(60_000);
	expect(runner).not.toHaveBeenCalled();
	change('open.txt');
	await pass(5_000);
	expect(prompts()).toHaveLength(1);
});

(fs.existsSync(__filename.toUpperCase()) ? it : it.skip)('leaves it out for a task whose folder is spelled in another letter case too', async () => {
	const { change } = watch({ folder: '', quietSeconds: 5 }, { workspaceId: caseId, folder: path.join(base, 'CASE') });
	change(path.join('private', 'diary.txt'));
	await pass(60_000);
	expect(runner).not.toHaveBeenCalled();
});

it('watches the folder the task works in', () => {
	const own = path.join(base, 'own');
	fs.mkdirSync(own);
	expect(watch({ folder: '' }, { folder: own }).folder).toBe(own);
});

it('does not follow a link that was put in place of the watched folder', () => {
	fs.rmSync(path.join(base, 'data', 'workspace', 'inbox'), { recursive: true });
	fs.symlinkSync(path.join(base, 'case'), path.join(base, 'data', 'workspace', 'inbox'));
	watch({ folder: 'inbox' });
	expect(watched).toEqual([]);
	expect(watchers.has('task-1')).toBe(false);
});

it('starts nothing for a change just before the task was deleted, and closes the watch', async () => {
	const { change, watcher } = watch({ folder: 'inbox', quietSeconds: 5 });
	change('a.txt');
	deleteSchedule('task-1');
	expect(watcher.close).toHaveBeenCalled();
	await pass(60_000);
	expect(runner).not.toHaveBeenCalled();
});

it('lets go of a folder that can no longer be watched', () => {
	const { watcher } = watch({ folder: 'inbox' });
	watcher.emit('error', new Error('EPERM'));
	expect(watcher.close).toHaveBeenCalled();
	expect(watchers.has('task-1')).toBe(false);
});

it('keeps the changed files it has gathered when the name or the text of the task is changed', async () => {
	const { change, watcher } = watch({ folder: 'inbox', quietSeconds: 5 });
	change('a.txt');
	updateSchedule('task-1', { name: 'Sorting', prompt: 'Sort it' });
	expect(watcher.close).not.toHaveBeenCalled();
	await pass(5_000);
	expect(prompts()).toHaveLength(1);
	expect(prompts()[0]).toContain('Sort it');
	expect(prompts()[0]).toContain(JSON.stringify(['a.txt']));
});

it('watches a folder again whose watch broke off, with the next change of the task', () => {
	watch({ folder: 'inbox' }).watcher.emit('error', new Error('EPERM'));
	updateSchedule('task-1', { name: 'Sorting' });
	expect(watched).toHaveLength(2);
	expect(watchers.has('task-1')).toBe(true);
});
