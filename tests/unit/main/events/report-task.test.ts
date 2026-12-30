import { reportTask } from '../../../../src/main/events/task';
import type { WorkEvent } from '../../../../src/shared/event_types';

const ended = (chat: string | undefined, type: WorkEvent['type'] = 'task.finished'): WorkEvent =>
	({
		id: 'evt',
		type,
		ts: '',
		source: 'task/1',
		schema: 1,
		payload: { durationMs: 1, originChatId: chat, workspaceId: 'default', name: 'Daily', report: 'done' },
	}) as WorkEvent;

it('wakes the origin chat once per minute and only when it is idle', () => {
	const wake = jest.fn(() => Promise.resolve());
	reportTask(ended(undefined), () => false, wake);
	reportTask(ended('busy'), () => true, wake);
	expect(wake).not.toHaveBeenCalled();
	reportTask(ended('chat-a'), () => false, wake);
	reportTask(ended('chat-a'), () => false, wake);
	reportTask(ended('chat-b', 'task.failed'), () => false, wake);
	expect(wake).toHaveBeenCalledTimes(2);
	expect(wake.mock.calls).toEqual([
		['chat-a', 'default', expect.stringMatching(/Task "Daily" finished\..*<task_result>\ndone\n/s)],
		['chat-b', 'default', expect.stringContaining('Task "Daily" failed')],
	]);
});
