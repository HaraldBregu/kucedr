import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { messagesFile } from '../../../../src/main/agent/session/session_messages_file';
import { inbox, markRead } from '../../../../src/main/tasks';
import { links } from '../../../../src/main/tasks/tasks_links';
import { getTaskState, setTaskState } from '../../../../src/main/tasks/tasks_store';
import type { TaskRun, TaskSchedule } from '../../../../src/main/tasks/tasks_types';

const previous = process.env.KUCEDR_E2E_DATA_ROOT;
let base: string;

function reply(...texts: string[]): string {
	const id = randomUUID();
	const file = messagesFile(path.join(base, 'sessions'), id);
	fs.mkdirSync(path.dirname(file), { recursive: true });
	const messages = [{ role: 'user', content: 'Go' }, ...texts.map((content) => ({ role: 'assistant', content }))];
	fs.writeFileSync(file, JSON.stringify(messages));
	return id;
}

const schedule = (id: string, runs: TaskRun[], overrides: Partial<TaskSchedule> = {}): TaskSchedule => ({
	id,
	name: `Task ${id}`,
	prompt: 'Do it',
	sessionIds: [],
	runs,
	createdAt: '2026-12-01T00:00:00.000Z',
	updatedAt: '2026-12-01T00:00:00.000Z',
	...overrides,
});

beforeEach(() => {
	base = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-inbox-'));
	process.env.KUCEDR_E2E_DATA_ROOT = base;
});

afterEach(() => {
	setTaskState({ schedules: [] });
	process.env.KUCEDR_E2E_DATA_ROOT = previous;
	fs.rmSync(base, { recursive: true, force: true });
});

describe('inbox', () => {
	it('lists the runs of this workspace, the newest first, each with its last reply and the links in it', () => {
		const sessionId = reply('Looking', 'Done, see [the page](https://example.com/a).');
		setTaskState({
			schedules: [
				schedule('a', [{ at: '2026-12-02T09:00:00.000Z', sessionId }, { at: '2026-12-01T09:00:00.000Z', error: 'no network' }]),
				schedule('b', [{ at: '2026-12-03T09:00:00.000Z' }]),
				schedule('c', [{ at: '2026-12-04T09:00:00.000Z' }], { workspaceId: randomUUID() }),
			],
		});
		expect(inbox()).toMatchObject([
			{ taskId: 'b', name: 'Task b', report: '', links: [] },
			{
				taskId: 'a',
				report: 'Done, see [the page](https://example.com/a).',
				links: [{ url: 'https://example.com/a', title: 'the page' }],
			},
			{ taskId: 'a', error: 'no network', report: '' },
		]);
	});

	it('gives 50 runs and 2,000 characters of each at most, with the links after them too', () => {
		const sessionId = reply(`${'x'.repeat(2_500)} https://example.com/late`);
		const runs = Array.from({ length: 60 }, (_, index) => ({ at: new Date(index * 1000).toISOString(), sessionId }));
		setTaskState({ schedules: [schedule('a', runs)] });
		const reports = inbox();
		expect(reports).toHaveLength(50);
		expect(reports[0]!.at).toBe(runs[59]!.at);
		expect(reports[0]!.report).toHaveLength(2_000);
		expect(reports[0]!.links).toEqual([{ url: 'https://example.com/late' }]);
	});

	it('marks one run as read, or every run of the task', () => {
		const [first, second] = ['2026-12-02T09:00:00.000Z', '2026-12-01T09:00:00.000Z'];
		setTaskState({ schedules: [schedule('a', [{ at: first, read: false }, { at: second, read: false }])] });
		markRead('a', second);
		expect(getTaskState().schedules[0]!.runs!.map((run) => run.read)).toEqual([false, true]);
		markRead('a');
		expect(getTaskState().schedules[0]!.runs!.map((run) => run.read)).toEqual([true, true]);
	});
});

describe('links', () => {
	it.each([
		['Read https://example.com/a, then https://example.com/b.', ['https://example.com/a', 'https://example.com/b']],
		['**https://example.com/a**', ['https://example.com/a']],
		['(see https://example.com/a)', ['https://example.com/a']],
		['https://en.wikipedia.org/wiki/Rome_(city)', ['https://en.wikipedia.org/wiki/Rome_(city)']],
		['https://example.com/a and again https://example.com/a', ['https://example.com/a']],
		['javascript:alert(1) file:///etc/passwd [x](javascript:alert(1))', []],
		['<https://example.com/a>', ['https://example.com/a']],
	])('finds the web addresses in %s', (text, expected) => {
		expect(links(text).map((link) => link.url)).toEqual(expected);
	});

	it('takes the title of a Markdown link', () => {
		expect(links('[Rome](https://en.wikipedia.org/wiki/Rome_(city)) and [x](http://example.com)')).toEqual([
			{ url: 'https://en.wikipedia.org/wiki/Rome_(city)', title: 'Rome' },
			{ url: 'http://example.com', title: 'x' },
		]);
	});
});
