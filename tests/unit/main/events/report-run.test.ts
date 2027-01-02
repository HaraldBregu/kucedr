import { reportRun } from '../../../../src/main/events/report';
import { runRecords } from '../../../../src/main/runs/records';
import type { WorkEvent } from '../../../../src/shared/event_types';

const root = process.env.KUCEDR_E2E_DATA_ROOT;
const free = (): boolean => false;
const wake = jest.fn((_chat: string, _workspace: string, _report: string) => Promise.resolve());

beforeAll(() => {
	process.env.KUCEDR_E2E_DATA_ROOT = `${root}-report-run`;
	runRecords();
});
afterAll(() => void (process.env.KUCEDR_E2E_DATA_ROOT = root));

const add = (id: string, chatId: string, source = 'interactive'): void =>
	void runRecords().set(id, { id, chatId, workspaceId: 'default', source, state: 'running', command: 'make', startedAt: '' } as never);
const event = (id: string, type: 'script.started' | 'script.exited', payload: object = { durationMs: 4_200, exitCode: 0 }): WorkEvent =>
	({ id: 'evt', type, ts: '', source: `script/${id}`, schema: 1, payload }) as WorkEvent;

it('tells a chat that its background command ended, at most once a minute', () => {
	jest.useFakeTimers({ now: 10_000_000 });
	try {
		for (const id of ['a1', 'a2', 'a3']) add(id, 'chat-a');
		add('b1', 'chat-b');
		reportRun(event('a1', 'script.exited', { durationMs: 4_200, exitCode: 2 }), free, wake);
		expect(wake).toHaveBeenCalledWith('chat-a', 'default', expect.stringContaining('a1 exited with code 2 after 4s'));
		reportRun(event('a2', 'script.exited'), free, wake);
		reportRun(event('b1', 'script.exited'), free, wake);
		expect(wake.mock.calls.map(([chat]) => chat)).toEqual(['chat-a', 'chat-b']);
		jest.advanceTimersByTime(60_000);
		reportRun(event('a3', 'script.exited'), free, wake);
		expect(wake).toHaveBeenCalledTimes(3);
	} finally {
		jest.useRealTimers();
	}
});

it('starts no turn for a busy chat, a command that was stopped, one of a background run, or one it does not know', () => {
	add('c1', 'chat-c');
	add('c2', 'chat-c2', 'task');
	reportRun(event('c1', 'script.exited'), () => true, wake);
	reportRun(event('c1', 'script.exited', { durationMs: 1, signal: 'SIGTERM' }), free, wake);
	reportRun(event('c2', 'script.exited'), free, wake);
	reportRun(event('gone', 'script.exited'), free, wake);
	expect(wake).not.toHaveBeenCalled();
	reportRun(event('c1', 'script.exited'), free, wake);
	expect(wake).toHaveBeenCalledTimes(1);
});

it('does not answer a command that the report itself started, so a chat cannot go on by itself', async () => {
	jest.useFakeTimers({ now: 20_000_000, doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
	try {
		let end!: () => void;
		wake.mockImplementationOnce(() => new Promise<void>((resolve) => (end = resolve)));
		for (const id of ['d1', 'd2', 'd3']) add(id, 'chat-d');
		reportRun(event('d1', 'script.exited'), free, wake);
		reportRun(event('d2', 'script.started', { workspaceId: 'default', chatId: 'chat-d' }), free, wake);
		end();
		await new Promise((resolve) => setImmediate(resolve));
		reportRun(event('d3', 'script.started', { workspaceId: 'default', chatId: 'chat-d' }), free, wake);
		jest.advanceTimersByTime(60_000);
		reportRun(event('d2', 'script.exited'), free, wake);
		expect(wake).toHaveBeenCalledTimes(1);
		reportRun(event('d3', 'script.exited'), free, wake);
		expect(wake).toHaveBeenCalledTimes(2);
	} finally {
		jest.useRealTimers();
	}
});

it('tells a bot of every command that ended, also a stopped one, and starts no turn of its own', () => {
	for (const id of ['e1', 'e2']) add(id, 'chat-e');
	const tell = jest.fn((_chat: string, _workspace: string, _process: string, _report: string) => true);
	reportRun(event('e1', 'script.exited'), () => true, wake, tell);
	reportRun(event('e2', 'script.exited', { durationMs: 1, signal: 'SIGKILL' }), free, wake, tell);
	expect(tell.mock.calls.map(([chat, , process]) => [chat, process])).toEqual([['chat-e', 'e1'], ['chat-e', 'e2']]);
	expect(tell.mock.calls[1][3]).toContain('ended by SIGKILL');
	expect(wake).not.toHaveBeenCalled();
	tell.mockReturnValue(false);
	reportRun(event('e1', 'script.exited'), free, wake, tell);
	expect(wake).toHaveBeenCalledTimes(1);
});
