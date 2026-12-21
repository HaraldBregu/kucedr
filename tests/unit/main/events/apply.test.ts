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
