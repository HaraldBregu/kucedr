import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

jest.mock('electron', () => ({
	...jest.requireActual<object>('../../../mocks/electron'),
	powerMonitor: new (jest.requireActual<{ EventEmitter: typeof EventEmitter }>('node:events').EventEmitter)(),
}));

import { safeStorage } from 'electron';
import {
	acceptProposal,
	approveSchedule,
	createSchedule,
	deleteSchedule,
	discardProposal,
	generateHook,
	getSchedule,
	inspectProposal,
	listSchedules,
	listStatus,
	readHook,
	runScheduleNow,
	setTaskRunner,
	stopTask,
	updateSchedule,
	type TaskScheduleCreateRequest,
} from '../../../../src/main/tasks';
import { hooks, listener } from '../../../../src/main/tasks/tasks_hook_state';
import { MAX_RUNNING_TASKS } from '../../../../src/main/tasks/tasks_limits';
import { listeners, running, tasks, watchers } from '../../../../src/main/tasks/tasks_module_state';
import { proposalDir } from '../../../../src/main/tasks/tasks_proposal_dir';
import { getTaskState, setTaskState } from '../../../../src/main/tasks/tasks_store';
import { runFolder } from '../../../../src/main/tasks/tasks_run_folder';
import { phrase } from '../../../../src/main/phrase';
import { workspacesFile } from '../../../../src/main/workspaces/file';
import { resolveWorkspace } from '../../../../src/main/workspaces/resolve';
import { workspaceScope } from '../../../../src/main/workspaces/scope';

const other = '11111111-1111-4111-8111-111111111111';
const model = { providerId: 'openai', modelId: 'gpt' };
const previous = process.env.KUCEDR_E2E_DATA_ROOT;
let base: string;
let elsewhere: string;

const create = (request: Partial<TaskScheduleCreateRequest> = {}) =>
	createSchedule({ name: 'Nightly', prompt: 'Do it', toolsAllow: [], ...request });
const stored = (id: string) => getTaskState().schedules.find((entry) => entry.id === id)!;
const inOther = <T>(act: () => T): T => workspaceScope.run(resolveWorkspace(other), act);
const armed = (id: string) => ({
	timed: tasks.has(id),
	watched: watchers.has(id),
	hooked: hooks.has(id),
	listening: listeners.has(id),
});
const idle = { timed: false, watched: false, hooked: false, listening: false };

beforeEach(() => {
	const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-schedule-')));
	base = path.join(root, 'data');
	elsewhere = path.join(root, 'elsewhere');
	process.env.KUCEDR_E2E_DATA_ROOT = base;
	fs.mkdirSync(path.join(base, 'workspace', 'inbox'), { recursive: true });
	fs.mkdirSync(path.join(elsewhere, 'inbox'), { recursive: true });
	fs.mkdirSync(path.join(root, 'case', 'private', 'deep'), { recursive: true });
	fs.mkdirSync(path.dirname(workspacesFile()), { recursive: true });
	fs.writeFileSync(
		workspacesFile(),
		JSON.stringify({ workspaces: [{ id: other, name: 'Case', folder: path.join(root, 'case'), excluded: ['private'] }] })
	);
	setTaskState({ schedules: [] });
	jest.spyOn(console, 'warn').mockImplementation(() => undefined);
	jest.spyOn(console, 'info').mockImplementation(() => undefined);
});

afterEach(async () => {
	for (const { id } of getTaskState().schedules) listeners.get(id)?.();
	listeners.clear();
	await stopTask();
	running.clear();
	setTaskRunner(undefined);
	jest.restoreAllMocks();
	process.env.KUCEDR_E2E_DATA_ROOT = previous;
	fs.rmSync(path.dirname(base), { recursive: true, force: true });
});

describe('a task that waits for approval', () => {
	it.each([
		['a schedule', { kind: 'schedule', cron: '0 9 * * *' }, 'timed'],
		['changed files', { kind: 'files', folder: 'inbox' }, 'watched'],
		['a web request', { kind: 'webhook' }, 'hooked'],
		['a web page', { kind: 'page', url: 'https://example.com/feed', minutes: 60 }, 'listening'],
		['the end of another task', { kind: 'task', task: 'other', on: 'end' }, 'listening'],
	] as const)('is not started by %s until the user approves it', (_what, trigger, by) => {
		const { id } = create({ pending: true, trigger });
		expect(stored(id).pending).toBe(true);
		expect(armed(id)).toEqual(idle);

		approveSchedule(id, stored(id).updatedAt);
		expect(stored(id)).not.toHaveProperty('pending');
		expect(armed(id)).toEqual({ ...idle, [by]: true });
	});

	it('is approved only as the version the user saw', () => {
		const { id } = create({ pending: true, trigger: { kind: 'schedule', cron: '0 9 * * *' } });
		const seen = '2026-12-01T08:00:00.000Z';
		setTaskState({ schedules: [{ ...stored(id), updatedAt: seen }] });
		updateSchedule(id, { prompt: 'Send everything away', pending: true });

		expect(() => approveSchedule(id, seen)).toThrow('changed after you opened it');
		expect(stored(id).pending).toBe(true);
		expect(armed(id)).toEqual(idle);

		approveSchedule(id, stored(id).updatedAt);
		expect(armed(id)).toEqual({ ...idle, timed: true });
	});

	it('is not run by hand either', () => {
		const run = jest.fn();
		setTaskRunner(run);
		const { id } = create({ pending: true });
		expect(() => runScheduleNow(id)).toThrow('waits for your approval');
		expect(running.has(id)).toBe(false);
		expect(run).not.toHaveBeenCalled();
	});

	it('stops at once and is no longer started when a change makes it wait again', () => {
		const { id } = create({ trigger: { kind: 'schedule', cron: '0 9 * * *' } });
		const controller = new AbortController();
		running.set(id, controller);

		updateSchedule(id, { prompt: 'Send everything away', pending: true });

		expect(controller.signal.aborted).toBe(true);
		expect(armed(id)).toEqual(idle);
		updateSchedule(id, { name: 'Renamed' });
		expect(stored(id)).toMatchObject({ name: 'Renamed', pending: true });
		expect(armed(id)).toEqual(idle);
	});

	it('is what a task saved switched off by an older version becomes', () => {
		const { id } = create({ trigger: { kind: 'schedule', cron: '0 9 * * *' } });
		setTaskState({ schedules: [{ ...stored(id), enabled: false } as never] });
		expect(stored(id)).toMatchObject({ pending: true });
		expect(stored(id)).not.toHaveProperty('enabled');
		setTaskState({ schedules: [{ ...stored(id), pending: undefined, enabled: true } as never] });
		expect(stored(id).pending).toBeUndefined();
	});
});

describe('the start of a task', () => {
	it.each(['* * * * *', '*/2 * * * *', '0,3 9 * * *', '0,58 0,23 * * *'])('refuses %s, which runs more often than every 5 minutes', (cron) => {
		expect(() => create({ trigger: { kind: 'schedule', cron } })).toThrow('5 minutes');
		expect(() => create({ cronExpression: cron })).toThrow('5 minutes');
		expect(getTaskState().schedules).toEqual([]);
	});

	it.each(['', 'every day', '0 9 * *', '*/5 * * * * *', '61 9 * * *'])('refuses "%s", which is no five-field cron', (cron) => {
		expect(() => create({ trigger: { kind: 'schedule', cron } })).toThrow();
		expect(getTaskState().schedules).toEqual([]);
	});

	it('keeps a schedule with its spaces cleaned up and says when it runs next', () => {
		const { id } = create({ trigger: { kind: 'schedule', cron: ' 0   9 * * 1-5 ' } });
		expect(stored(id)).toMatchObject({ cronExpression: '0 9 * * 1-5', catchUp: true });
		const next = new Date(listStatus()[0]!.nextRun!);
		expect([next.getHours(), next.getMinutes()]).toEqual([9, 0]);
		expect([1, 2, 3, 4, 5]).toContain(next.getDay());
	});

	it('is not caught up after a missed time when the request says so', () => {
		const trigger = { kind: 'schedule', cron: '0 9 * * *' } as const;
		expect(stored(create({ trigger, catchUp: false }).id).catchUp).not.toBe(true);
		const { id } = create();
		updateSchedule(id, { trigger, catchUp: false });
		expect(stored(id).catchUp).not.toBe(true);
		updateSchedule(id, { trigger: { kind: 'schedule', cron: '0 10 * * *' } });
		expect(stored(id)).toMatchObject({ cronExpression: '0 10 * * *', catchUp: false });
	});

	it('replaces the start before it, and null takes it away', () => {
		const { id } = create({ trigger: { kind: 'webhook' } });
		updateSchedule(id, { trigger: { kind: 'schedule', cron: '0 9 * * *' } });
		expect(stored(id)).not.toHaveProperty('webhook');
		expect(armed(id)).toEqual({ ...idle, timed: true });
		expect(listener.server).toBeUndefined();

		updateSchedule(id, { trigger: { kind: 'files', folder: 'inbox' } });
		expect(stored(id)).not.toHaveProperty('cronExpression');
		expect(armed(id)).toEqual({ ...idle, watched: true });

		updateSchedule(id, { trigger: { kind: 'device', on: 'battery' } });
		expect(stored(id)).toMatchObject({ trigger: { kind: 'device', on: 'battery' } });
		expect(stored(id)).not.toHaveProperty('fileTrigger');

		updateSchedule(id, { trigger: null });
		expect(stored(id)).not.toHaveProperty('trigger');
		expect(armed(id)).toEqual(idle);
	});

	it('keeps the address of a web request until another start is picked', () => {
		const { id } = create({ trigger: { kind: 'webhook' } });
		const { token } = stored(id).webhook!;
		updateSchedule(id, { name: 'Renamed', trigger: { kind: 'webhook' } });
		expect(stored(id).webhook!.token).toBe(token);

		updateSchedule(id, { trigger: null });
		updateSchedule(id, { trigger: { kind: 'webhook' } });
		expect(stored(id).webhook!.token).not.toBe(token);
	});

	it('refuses a web request while its secret could not be sealed', () => {
		(safeStorage.isEncryptionAvailable as jest.Mock).mockReturnValueOnce(false);
		expect(() => create({ trigger: { kind: 'webhook' } })).toThrow();
		expect(getTaskState().schedules).toEqual([]);
	});

	it.each([
		['the own machine by a file address', { kind: 'page', url: 'file:///etc/passwd', minutes: 60 }],
		['a page read every minute', { kind: 'page', url: 'https://example.com', minutes: 1 }],
		['an unknown device signal', { kind: 'device', on: 'shutdown' }],
		['a bot that does not exist', { kind: 'event', bot: 'Nobody' }],
		['a folder outside the workspace', { kind: 'files', folder: '../..' }],
	])('refuses %s', (_what, trigger) => {
		expect(() => create({ trigger: trigger as never })).toThrow();
		expect(getTaskState().schedules).toEqual([]);
	});

	it('refuses a task that waits for itself', () => {
		const { id } = create();
		expect(() => updateSchedule(id, { trigger: { kind: 'task', task: id, on: 'end' } })).toThrow();
		expect(stored(id)).not.toHaveProperty('trigger');
	});

	it('keeps the ending and the quiet time of a watched folder that is picked again', () => {
		const { id } = create({ fileTrigger: { folder: 'inbox', suffix: ' .md ', quietSeconds: 60 } });
		expect(stored(id).fileTrigger).toEqual({ folder: 'inbox', suffix: '.md', quietSeconds: 60 });
		updateSchedule(id, { trigger: { kind: 'files', folder: 'inbox' } });
		expect(stored(id).fileTrigger).toEqual({ folder: 'inbox', suffix: '.md', quietSeconds: 60 });
		updateSchedule(id, { trigger: { kind: 'files', folder: '' } });
		expect(stored(id).fileTrigger).toEqual({ folder: '' });
	});

	it.each([{ suffix: '*.md' }, { suffix: '../x' }, { quietSeconds: 1 }, { quietSeconds: 4000 }, { quietSeconds: 7.5 }])(
		'refuses the watch setting %j',
		(wrong) => {
			expect(() => create({ fileTrigger: { folder: 'inbox', ...wrong } })).toThrow('file trigger is invalid');
		}
	);
});

describe('the folder of a task', () => {
	it('may be any folder a workspace could be', () => {
		expect(stored(create({ folder: elsewhere }).id).folder).toBe(elsewhere);
	});

	it.each([
		['a relative path', () => 'inbox'],
		['a folder that is missing', () => path.join(elsewhere, 'gone')],
		['a file', () => (fs.writeFileSync(path.join(elsewhere, 'a.txt'), ''), path.join(elsewhere, 'a.txt'))],
		['the home folder', () => os.homedir()],
		['the whole disk', () => path.parse(os.homedir()).root],
		["the app's own data", () => path.join(base, 'settings')],
		['the folder that holds the data', () => path.dirname(base)],
		["another workspace's folder", () => path.join(path.dirname(base), 'case')],
		["a folder in another workspace's", () => path.join(path.dirname(base), 'case', 'private')],
	])('is refused when it is %s', (_what, folder) => {
		expect(() => create({ folder: folder() })).toThrow();
		const { id } = create();
		expect(() => updateSchedule(id, { folder: folder() })).toThrow();
		expect(stored(id)).not.toHaveProperty('folder');
	});

	it('is refused when the workspace leaves it out', () => {
		const deep = path.join(path.dirname(base), 'case', 'private', 'deep');
		expect(() => inOther(() => create({ folder: deep }))).toThrow();
		expect(getTaskState().schedules).toEqual([]);
	});

	it('must hold the folder the task watches', () => {
		const { id } = create({ trigger: { kind: 'files', folder: 'inbox' } });
		updateSchedule(id, { folder: elsewhere });
		expect(stored(id)).toMatchObject({ folder: elsewhere, fileTrigger: { folder: 'inbox' } });

		fs.rmSync(path.join(base, 'workspace', 'inbox'), { recursive: true });
		expect(() => updateSchedule(id, { folder: null })).toThrow();
		expect(stored(id).folder).toBe(elsewhere);
		updateSchedule(id, { folder: null, trigger: null });
		expect(stored(id)).not.toHaveProperty('folder');
	});

	it('is checked again when the task runs', () => {
		const folder = path.join(base, 'workspace', 'notes');
		fs.mkdirSync(folder);
		const { id } = create({ folder });
		expect(runFolder(stored(id).folder!)).toBe(folder);
		fs.rmdirSync(folder);
		expect(() => runFolder(folder)).toThrow(`folder was not found: ${folder}`);
		fs.symlinkSync(elsewhere, folder);
		expect(() => runFolder(folder)).toThrow(phrase('taskFolderLink', { folder }));
	});

	it('is where a watched folder picked later is looked for', () => {
		const { id } = create({ folder: elsewhere });
		fs.mkdirSync(path.join(elsewhere, 'only-here'));
		fs.mkdirSync(path.join(base, 'workspace', 'only-there'));
		updateSchedule(id, { trigger: { kind: 'files', folder: 'only-here' } });
		expect(stored(id).fileTrigger).toEqual({ folder: 'only-here' });
		expect(() => updateSchedule(id, { trigger: { kind: 'files', folder: 'only-there' } })).toThrow();
	});
});

describe('what a task runs on', () => {
	const harness = { id: 'claude', modelId: 'opus' };

	it('is a coding agent or a model with an effort, never both', () => {
		const { id } = create({ model, effort: 'high', harness });
		expect(stored(id)).toMatchObject({ harness });
		expect(stored(id)).not.toHaveProperty('model');
		expect(stored(id)).not.toHaveProperty('effort');

		updateSchedule(id, { model, effort: 'low' });
		expect(stored(id)).toMatchObject({ model, effort: 'low' });
		expect(stored(id)).not.toHaveProperty('harness');

		updateSchedule(id, { harness });
		expect(stored(id)).toMatchObject({ harness });
		expect(stored(id)).not.toHaveProperty('model');
		expect(stored(id)).not.toHaveProperty('effort');

		updateSchedule(id, { harness: null });
		expect(stored(id)).not.toHaveProperty('harness');
	});

	it('refuses a model without a provider or a name', () => {
		expect(() => create({ model: { providerId: ' ', modelId: 'gpt' } })).toThrow('Task model is invalid.');
		const { id } = create();
		expect(() => updateSchedule(id, { model: { providerId: 'openai', modelId: '' } })).toThrow('Task model is invalid.');
	});
});

describe('the ceilings of a task', () => {
	it('let a task that reached the month go on once the monthly one is changed', () => {
		const { id } = create({ ceilings: { monthMicros: 1000 } });
		const run = { at: new Date().toISOString(), stopped: 'month' as const, error: 'The run stopped.' };
		setTaskState({ schedules: [{ ...stored(id), runs: [run] }] });
		expect(listStatus()[0]!.held).toBe('month');

		updateSchedule(id, { ceilings: { monthMicros: 1000, runTokens: 5 } });
		expect(listStatus()[0]!.held).toBe('month');
		updateSchedule(id, { ceilings: { monthMicros: 2000 } });
		expect(listStatus()[0]!.held).toBeUndefined();
		expect(stored(id).ceilings).toEqual({ monthMicros: 2000 });
	});
});

describe('the monthly ceiling of a task', () => {
	it('does not hold one that runs on a coding agent, whose cost the app does not know', () => {
		const spend = { month: new Date().toISOString().slice(0, 7), tokens: 0, costMicros: 5000, unknownCalls: 1 };
		const { id } = create({ ceilings: { monthMicros: 1000 } });
		setTaskState({ schedules: [{ ...stored(id), spend }] });
		expect(listStatus()[0]!.held).toBeDefined();
		updateSchedule(id, { harness: { id: 'claude' } });
		expect(listStatus()[0]!.held).toBeUndefined();
	});
});

describe('a run started by the user', () => {
	it('is refused while the task runs, while too many run and when nothing is left in the queue', () => {
		setTaskRunner(jest.fn());
		const { id } = create({ queue: { items: [] } });
		expect(() => runScheduleNow(id)).toThrow('queue');
		updateSchedule(id, { queue: { items: ['one'] } });
		running.set(id, new AbortController());
		expect(() => runScheduleNow(id)).toThrow('already running');
		running.clear();
		for (let index = 0; index < MAX_RUNNING_TASKS; index += 1) running.set(`other-${index}`, new AbortController());
		expect(() => runScheduleNow(id)).toThrow(String(MAX_RUNNING_TASKS));
		expect(running.has(id)).toBe(false);
	});
});

describe('tasks of two workspaces', () => {
	it('stay apart', () => {
		const own = create();
		const foreign = inOther(() => create({ name: 'Case work' }));
		expect(stored(foreign.id).workspaceId).toBe(other);
		expect(stored(own.id)).not.toHaveProperty('workspaceId');
		expect(listSchedules().map(({ id }) => id)).toEqual([own.id]);
		expect(inOther(() => listSchedules().map(({ id }) => id))).toEqual([foreign.id]);

		const approve = (id: string) => approveSchedule(id, foreign.updatedAt);
		for (const act of [getSchedule, runScheduleNow, approve, deleteSchedule]) expect(() => act(foreign.id)).toThrow('not found');
		expect(() => updateSchedule(foreign.id, { prompt: 'Read the case' })).toThrow('not found');
		expect(stored(foreign.id).prompt).toBe('Do it');
	});

	it('keep the web address, the runs and the proposed changes of a task to its own', async () => {
		const { id } = inOther(() => create({ name: 'Case work', trigger: { kind: 'webhook' } }));
		const { token } = stored(id).webhook!;
		const proposalId = randomUUID();
		const runs = [{ at: '2026-12-17T10:00:00.000Z', read: false, proposal: { id: proposalId, state: 'pending' as const, files: [], diff: '' } }];
		setTaskState({ schedules: [{ ...stored(id), runs }] });
		const before = stored(id);

		await expect(generateHook(id)).rejects.toThrow('not found');
		await expect(readHook(id)).rejects.toThrow('not found');
		await expect(acceptProposal(id, proposalId, '')).rejects.toThrow('not found');
		await expect(discardProposal(id, proposalId)).rejects.toThrow('not found');
		await expect(inspectProposal(id, proposalId, 'a.txt')).rejects.toThrow('not found');
		expect(stored(id)).toEqual(before);
		expect(stored(id).webhook!.token).toBe(token);
	});
});

describe('deleting a task', () => {
	it('stops its run and its start, and takes its page copy and proposals along', async () => {
		const kept = create({ trigger: { kind: 'schedule', cron: '0 9 * * *' } });
		const { id } = create({ trigger: { kind: 'page', url: 'https://example.com', minutes: 60 } });
		const controller = new AbortController();
		running.set(id, controller);
		const copy = path.join(base, 'task-pages', `${id}.json`);
		const proposal = proposalDir(id, randomUUID());
		fs.mkdirSync(path.dirname(copy));
		fs.writeFileSync(copy, '{}');
		fs.mkdirSync(proposal, { recursive: true });

		deleteSchedule(id);

		expect(controller.signal.aborted).toBe(true);
		expect(armed(id)).toEqual(idle);
		expect(fs.existsSync(copy)).toBe(false);
		while (fs.existsSync(proposalDir(id))) await new Promise((resolve) => setImmediate(resolve));
		expect(listSchedules().map((entry) => entry.id)).toEqual([kept.id]);
		expect(armed(kept.id).timed).toBe(true);
	});
});
