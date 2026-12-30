import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BrowserWindow } from 'electron';
import { appPage } from './page';

const registerCommandWithEvent = jest.fn();

jest.mock('../../../../src/main/ipc/core/gateway', () => ({
	registerCommandWithEvent,
	registerQueryWithEvent: jest.fn(),
}));

import { TaskIpc } from '../../../../src/main/ipc/tasks';
import { stopTask } from '../../../../src/main/tasks';
import { getTaskState, setTaskState } from '../../../../src/main/tasks/tasks_store';
import type { TaskSchedule } from '../../../../src/main/tasks/tasks_types';
import { TaskChannels } from '../../../../src/shared/ipc_channels_definitions';

const frame = { ...appPage };
const sender = { mainFrame: frame };
const previous = process.env.KUCEDR_E2E_DATA_ROOT;
let base: string;
let task: TaskSchedule;

const save = (request: unknown): unknown =>
	registerCommandWithEvent.mock.calls.find(([channel]) => channel === TaskChannels.update)![1]({ sender, senderFrame: frame }, 'task-1', request);

beforeEach(() => {
	base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-task-update-')));
	process.env.KUCEDR_E2E_DATA_ROOT = base;
	(BrowserWindow.fromWebContents as jest.Mock).mockReturnValue({ id: 1, webContents: sender });
	task = {
		id: 'task-1',
		name: 'Nightly',
		description: 'Every morning',
		prompt: 'Do it',
		cronExpression: '0 9 * * *',
		toolsAllow: ['read'],
		skills: ['writer'],
		mcp: ['mcp__mail__read'],
		folder: base,
		ceilings: { runTokens: 1000 },
		model: { providerId: 'openai', modelId: 'gpt' },
		effort: 'high',
		catchUp: true,
		propose: true,
		sessionIds: [],
		createdAt: '2026-12-01T00:00:00.000Z',
		updatedAt: '2026-12-01T00:00:00.000Z',
	};
	setTaskState({ schedules: [task] });
	new TaskIpc().register({ windows: { has: () => true } as never, apps: { has: () => false } as never, agent: {} as never }, {} as never);
});

afterEach(async () => {
	await stopTask();
	process.env.KUCEDR_E2E_DATA_ROOT = previous;
	fs.rmSync(base, { recursive: true, force: true });
});

it('changes the settings of a task that are sent and leaves every other one as it is', () => {
	save({ prompt: 'Sort the letters' });
	expect(getTaskState().schedules[0]).toMatchObject({ ...task, prompt: 'Sort the letters', updatedAt: expect.any(String) });
	save({ ceilings: { runTokens: 5 } });
	expect(getTaskState().schedules[0]).toMatchObject({ ...task, prompt: 'Sort the letters', ceilings: { runTokens: 5 }, updatedAt: expect.any(String) });
});

it.each([['name', { name: ' ' }], ['text', { prompt: '' }]])('refuses an empty %s for a task that has one', (_what, request) => {
	expect(() => save(request)).toThrow('Invalid task.');
	expect(getTaskState().schedules).toEqual([task]);
});
