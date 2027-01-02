import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BrowserWindow, safeStorage } from 'electron';
import { appPage } from './page';

const registerCommandWithEvent = jest.fn();
const registerQueryWithEvent = jest.fn();

jest.mock('../../../../src/main/ipc/core/gateway', () => ({
	registerCommandWithEvent,
	registerQueryWithEvent,
}));

import { TaskIpc } from '../../../../src/main/ipc/tasks';
import { setTaskRunner, stopTask } from '../../../../src/main/tasks';
import { running } from '../../../../src/main/tasks/tasks_module_state';
import { getTaskState, setTaskState } from '../../../../src/main/tasks/tasks_store';
import type { TaskSchedule } from '../../../../src/main/tasks/tasks_types';
import { TaskChannels } from '../../../../src/shared/ipc_channels_definitions';

const listSessions = jest.fn();
const windows = { has: jest.fn() };
const apps = { has: jest.fn() };
const frame = { ...appPage };
const sender = { mainFrame: frame };
const event = { sender, senderFrame: frame };
const previous = process.env.KUCEDR_E2E_DATA_ROOT;
let base: string;

const handlers = (): [string, (...args: unknown[]) => unknown][] =>
	[...registerCommandWithEvent.mock.calls, ...registerQueryWithEvent.mock.calls] as never;
const call = <T = unknown>(channel: string, ...args: unknown[]): T =>
	handlers().find(([registered]) => registered === channel)![1](event, ...args) as T;
const stored = (id = 'task-1'): TaskSchedule => getTaskState().schedules.find((entry) => entry.id === id)!;

function schedule(overrides: Partial<TaskSchedule> = {}): TaskSchedule {
	return {
		id: 'task-1',
		name: 'Nightly',
		prompt: 'Do it',
		toolsAllow: ['read'],
		sessionIds: [],
		createdAt: '2026-12-01T00:00:00.000Z',
		updatedAt: '2026-12-01T00:00:00.000Z',
		...overrides,
	};
}

beforeEach(() => {
	jest.spyOn(console, 'warn').mockImplementation(() => undefined);
	base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-task-ipc-')));
	process.env.KUCEDR_E2E_DATA_ROOT = base;
	fs.mkdirSync(path.join(base, 'workspace', 'inbox'), { recursive: true });
	apps.has.mockReset().mockReturnValue(false);
	windows.has.mockReset().mockReturnValue(true);
	listSessions.mockReset();
	(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({ id: 1, webContents: sender });
	setTaskState({ schedules: [schedule()] });
	new TaskIpc().register({ windows: windows as never, apps: apps as never, agent: { listSessions } as never }, {} as never);
});

afterEach(async () => {
	await stopTask();
	setTaskRunner(undefined);
	running.clear();
	jest.restoreAllMocks();
	process.env.KUCEDR_E2E_DATA_ROOT = previous;
	fs.rmSync(base, { recursive: true, force: true });
});

it.each(['subframe', 'app', 'unknown'])('rejects every task endpoint from an untrusted %s renderer', (kind) => {
	if (kind === 'app') apps.has.mockReturnValue(true);
	if (kind === 'unknown') windows.has.mockReturnValue(false);
	const incoming = kind === 'subframe' ? { ...event, senderFrame: { ...appPage } } : event;
	const before = getTaskState();

	expect(handlers()).toHaveLength(Object.keys(TaskChannels).length);
	for (const [, handler] of handlers()) expect(() => handler(incoming, 'task-1', {}, '')).toThrow('Privileged IPC');
	expect(getTaskState()).toEqual(before);
});

it.each([
	TaskChannels.update,
	TaskChannels.history,
	TaskChannels.markRead,
	TaskChannels.acceptProposal,
	TaskChannels.discardProposal,
	TaskChannels.inspectProposal,
	TaskChannels.runNow,
	TaskChannels.stop,
	TaskChannels.delete,
	TaskChannels.approve,
	TaskChannels.webhookGenerate,
	TaskChannels.webhookRemove,
	TaskChannels.webhookRead,
])('refuses an id that is not text on %s', (channel) => {
	expect(() => call(channel, { id: 'task-1' }, {}, {})).toThrow(/^Invalid task/);
});

it('returns the agent sessions created by a task', () => {
	const session = { id: 'session-1', title: 'Nightly run', createdAtMs: 2 };
	setTaskState({ schedules: [schedule({ sessionIds: ['session-1'] })] });
	listSessions.mockReturnValue([session, { id: 'other', title: 'Other', createdAtMs: 1 }]);

	expect(call(TaskChannels.history, 'task-1')).toEqual([session]);
	expect(listSessions).toHaveBeenCalledWith('task');
});

it('approves a task that waits for the user, in the version that was on screen only', () => {
	setTaskState({ schedules: [schedule({ pending: true })] });

	expect(() => call(TaskChannels.approve, 'task-1')).toThrow('Invalid task');
	expect(() => call(TaskChannels.approve, 'task-1', '2026-11-30T00:00:00.000Z')).toThrow('changed after you opened it');
	expect(stored().pending).toBe(true);

	expect(call(TaskChannels.approve, 'task-1', '2026-12-01T00:00:00.000Z')).not.toHaveProperty('pending');
	expect(stored()).not.toHaveProperty('pending');
});

it('stops the run of a task and tells whether it runs', () => {
	const controller = new AbortController();
	expect(call(TaskChannels.status)).toMatchObject([{ id: 'task-1', running: false }]);
	running.set('task-1', controller);
	expect(call(TaskChannels.status)).toMatchObject([{ id: 'task-1', running: true }]);
	call(TaskChannels.stop, 'task-1');
	expect(controller.signal.aborted).toBe(true);
});

describe('saving a task from the form', () => {
	const request = { name: 'Mail', prompt: 'Sort the mail', toolsAllow: ['read'] };

	it('saves every setting the form sends', () => {
		const outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-task-folder-')));
		try {
			const made = call<TaskSchedule>(TaskChannels.create, {
				...request,
				description: 'Every morning',
				skills: ['writer'],
				mcp: ['mcp__mail__read'],
				folder: outside,
				ceilings: { runTokens: 1000, monthMicros: 5_000_000 },
				trigger: { kind: 'schedule', cron: '0 9 * * *' },
				harness: { id: 'claude', effort: 'high', env: { KEY: 'x' } },
			});
			expect(stored(made.id)).toMatchObject({
				...request,
				description: 'Every morning',
				skills: ['writer'],
				mcp: ['mcp__mail__read'],
				folder: outside,
				ceilings: { runTokens: 1000, monthMicros: 5_000_000 },
				cronExpression: '0 9 * * *',
				harness: { id: 'claude', effort: 'high' },
			});
			expect(stored(made.id).harness).not.toHaveProperty('env');
		} finally {
			fs.rmSync(outside, { recursive: true, force: true });
		}
	});

	it('takes nothing the form does not own', () => {
		const made = call<TaskSchedule>(TaskChannels.create, {
			...request,
			id: 'mine',
			workspaceId: 'other',
			originChatId: 'chat',
			webhook: { token: 'known' },
			spend: { month: '2026-12', tokens: 0, costMicros: -5, unknownCalls: 0 },
			sessionIds: ['someone-elses'],
		});
		const saved = stored(made.id);
		expect(saved.id).not.toBe('mine');
		expect(saved.sessionIds).toEqual([]);
		for (const key of ['workspaceId', 'originChatId', 'webhook', 'spend']) expect(saved).not.toHaveProperty(key);
	});

	it.each([
		['no name', { name: ' ' }],
		['no prompt', { prompt: '' }],
		['no tools', { toolsAllow: undefined }],
		['tools that are no list', { toolsAllow: 'bash' }],
		['a skill that is no text', { skills: [{ name: 'writer' }] }],
		['MCP tools that are no list', { mcp: { mail: true } }],
		['a folder that is no text', { folder: 5 }],
		['an effort nobody knows', { effort: 'maximal' }],
		['a start without a kind', { trigger: { cron: '0 9 * * *' } }],
		['a start that is text', { trigger: 'schedule' }],
		['a queue that is text', { queue: 'one' }],
		['no ceilings at all', { ceilings: null }],
		['a model without a provider', { model: { modelId: 'm' } }],
		['a file trigger without a folder', { fileTrigger: { suffix: '.md' } }],
		['a propose that is no switch', { propose: 'yes' }],
		['a catch-up that is no switch', { catchUp: 1 }],
	])('refuses %s', (_what, wrong) => {
		expect(() => call(TaskChannels.create, { ...request, ...wrong })).toThrow('Invalid task.');
		expect(getTaskState().schedules).toHaveLength(1);
	});

	it('refuses an unknown start and saves nothing', () => {
		expect(() => call(TaskChannels.create, { ...request, trigger: { kind: 'moon' } })).toThrow();
		expect(getTaskState().schedules).toHaveLength(1);
	});

	it('clears a model, a coding agent and a folder that are sent as null', () => {
		setTaskState({
			schedules: [schedule({ model: { providerId: 'openai', modelId: 'gpt' }, effort: 'high', folder: base })],
		});
		call(TaskChannels.update, 'task-1', { ...request, model: null, effort: null, harness: null, folder: null });
		for (const key of ['model', 'effort', 'harness', 'folder']) expect(stored()).not.toHaveProperty(key);
	});

	it('keeps running missed times and working on a copy when the form is saved without them', () => {
		setTaskState({ schedules: [schedule({ cronExpression: '0 9 * * *', catchUp: true, propose: true })] });
		call(TaskChannels.update, 'task-1', { ...request, model: null, effort: null, harness: null, mcp: [], ceilings: {} });
		expect(stored()).toMatchObject({ name: 'Mail', catchUp: true, propose: true });
	});
});

describe('the webhook of a task', () => {
	it('keeps the token sealed, shows it to the trusted page only and forgets it when removed', async () => {
		(safeStorage.encryptString as jest.Mock).mockImplementationOnce((value: string) => Buffer.from(`sealed:${value}`));
		(safeStorage.decryptString as jest.Mock).mockImplementation((value: Buffer) => value.toString().replace('sealed:', ''));
		const { token, port } = await call<Promise<{ token: string; port: number }>>(TaskChannels.webhookGenerate, 'task-1');

		expect(token).toHaveLength(43);
		expect(JSON.stringify(stored())).not.toContain(token);
		expect(Buffer.from(stored().webhook!.token, 'base64').toString()).toBe(`sealed:${token}`);
		expect(call(TaskChannels.webhookPort)).toBe(port);
		await expect(call(TaskChannels.webhookRead, 'task-1')).resolves.toEqual({ token, port });

		call(TaskChannels.webhookRemove, 'task-1');
		expect(stored()).not.toHaveProperty('webhook');
		expect(call(TaskChannels.webhookPort)).toBeUndefined();
		await expect(call(TaskChannels.webhookRead, 'task-1')).rejects.toThrow();
	});
});

it.each([
	TaskChannels.update,
	TaskChannels.runNow,
	TaskChannels.stop,
	TaskChannels.delete,
	TaskChannels.approve,
	TaskChannels.history,
	TaskChannels.markRead,
	TaskChannels.webhookRemove,
])('does not reach a task of another workspace on %s', (channel) => {
	const foreign = schedule({ id: 'task-2', workspaceId: '11111111-1111-4111-8111-111111111111', pending: true });
	setTaskState({ schedules: [foreign] });
	running.set('task-2', new AbortController());

	const more = { [TaskChannels.update]: [{ name: 'x', prompt: 'y' }], [TaskChannels.approve]: [foreign.updatedAt] } as Record<string, unknown[]>;
	expect(() => call(channel, 'task-2', ...(more[channel] ?? []))).toThrow('not found');
	expect(getTaskState().schedules).toEqual([foreign]);
	expect(running.get('task-2')!.signal.aborted).toBe(false);
	expect(call(TaskChannels.list)).toEqual([]);
	expect(call(TaskChannels.status)).toEqual([]);
});
