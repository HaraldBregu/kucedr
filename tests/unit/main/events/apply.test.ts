import { applyEvent } from '../../../../src/main/events/apply';
import { reportTask } from '../../../../src/main/events/task';
import type { BoardEntry, WorkEvent } from '../../../../src/shared/event_types';

const event = (type: WorkEvent['type']): WorkEvent =>
	({
		id: 'evt',
		type,
		ts: '2026-12-17T10:00:00.000Z',
		source: 'task/1',
		schema: 1,
		payload: { durationMs: 1, originChatId: 'chat', workspaceId: 'default', name: 'Daily' },
	}) as WorkEvent;

it('takes a stopped task off the board and tells its origin chat nothing', () => {
	const board = new Map<string, BoardEntry>();
	const wake = jest.fn(() => Promise.resolve());
	applyEvent(board, event('task.started'));
	expect(board.get('task/1')?.state).toBe('running');

	applyEvent(board, event('task.stopped'));
	reportTask(event('task.stopped'), () => false, wake);

	expect(board.size).toBe(0);
	expect(wake).not.toHaveBeenCalled();
});

it('shows how a command ended', () => {
	const board = new Map<string, BoardEntry>();
	const end = (payload: object): BoardEntry | undefined => {
		applyEvent(board, { ...event('script.started'), source: 'script/1' } as WorkEvent);
		applyEvent(board, { ...event('script.exited'), source: 'script/1', payload } as WorkEvent);
		return board.get('script/1');
	};
	expect(end({ exitCode: 0 })).toMatchObject({ state: 'done', exitCode: 0 });
	expect(end({ exitCode: 2 })).toMatchObject({ state: 'failed', exitCode: 2 });
	expect(end({ signal: 'SIGTERM' })).toMatchObject({ state: 'failed', signal: 'SIGTERM' });
});

const bot = (id: number, type: 'bot.finished' | 'bot.failed' | 'bot.notified', payload: object = {}): WorkEvent =>
	({ id: `evt_${id}`, type, ts: '2026-12-30T10:00:00.000Z', source: 'bot/ada', schema: 1, payload: { bot: 'ada', name: 'Ada', workspaceId: 'default', session: 'chat', chain: ['ada'], durationMs: 1, ...payload } }) as WorkEvent;

it('lists every bot outcome with one plain line of what it said', () => {
	const board = new Map<string, BoardEntry>();
	applyEvent(board, bot(1, 'bot.finished', { task: 't', taskName: 'Read the mail', report: '# Report\n\n- **Three** letters came.\nMore.' }));
	applyEvent(board, bot(2, 'bot.failed', { report: 'half', error: 'No connection.' }));
	applyEvent(board, bot(3, 'bot.notified', { message: 'The price fell.' }));
	applyEvent(board, bot(4, 'bot.finished', { report: '# Done' }));
	expect([...board.values()].map(({ state, task, text, notice, chatId }) => ({ state, task, text, notice, chatId }))).toEqual([
		{ state: 'done', task: 'Read the mail', text: 'Three letters came.', chatId: 'chat' },
		{ state: 'failed', text: 'No connection.', chatId: 'chat' },
		{ state: 'done', text: 'The price fell.', notice: true, chatId: 'chat' },
		{ state: 'done', text: 'Done', chatId: 'chat' },
	]);
});

it('shows a script that ended in an error, or without a code, as failed', () => {
	const board = new Map<string, BoardEntry>();
	const script = (type: WorkEvent['type'], source: string, payload: object = {}): void => applyEvent(board, { ...event(type), source, payload: { sessionId: 'chat', workspaceId: 'default', ...payload } } as unknown as WorkEvent);
	for (const [source, exit] of [['ok', { exitCode: 0 }], ['error', { exitCode: 1 }], ['killed', { signal: 'SIGKILL' }]] as const) {
		script('script.started', source);
		script('script.exited', source, exit);
	}
	expect([...board].map(([source, { state }]) => [source, state])).toEqual([['ok', 'done'], ['error', 'failed'], ['killed', 'failed']]);
});

it('keeps the newest hundred bot outcomes and two hundred entries, but every one still running', () => {
	const board = new Map<string, BoardEntry>();
	const start = (id: number): void => applyEvent(board, { ...event('task.started'), source: `task/${id}` } as WorkEvent);
	start(0);
	for (let id = 1; id <= 101; id += 1) applyEvent(board, bot(id, 'bot.finished'));
	expect(board.has('evt_1')).toBe(false);
	expect(board.size).toBe(101);
	for (let id = 1; id <= 210; id += 1) {
		start(id);
		applyEvent(board, { ...event('task.finished'), source: `task/${id}` } as WorkEvent);
	}
	expect(board.size).toBeLessThanOrEqual(201);
	expect(board.get('task/0')?.state).toBe('running');
	expect(board.has('task/210')).toBe(true);
});
