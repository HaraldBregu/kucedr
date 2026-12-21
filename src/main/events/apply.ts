import type { BoardEntry, WorkEvent } from '../../shared/event_types';

const MAX_ENTRIES = 200;

export function applyEvent(board: Map<string, BoardEntry>, event: WorkEvent): void {
	if (event.type === 'script.started' || event.type === 'task.started') {
		board.delete(event.source);
		board.set(event.source, {
			kind: event.type === 'task.started' ? 'task' : 'script',
			id: event.source.slice(event.source.indexOf('/') + 1),
			state: 'running',
			startedAt: event.ts,
			workspaceId: event.payload.workspaceId,
			...(event.type === 'script.started' ? { chatId: event.payload.chatId } : {}),
			...(event.type === 'task.started' && event.payload.originChatId
				? { chatId: event.payload.originChatId }
				: {}),
		});
		for (const [source, entry] of board) {
			if (board.size <= MAX_ENTRIES) break;
			if (entry.state !== 'running') board.delete(source);
		}
		return;
	}
	const entry = board.get(event.source);
	if (!entry) return;
	if (event.type === 'script.exited')
		board.set(event.source, {
			...entry,
			state: event.payload.exitCode === 0 ? 'done' : 'failed',
			endedAt: event.ts,
			...(event.payload.exitCode === undefined ? {} : { exitCode: event.payload.exitCode }),
			...(event.payload.signal ? { signal: event.payload.signal } : {}),
		});
	if (event.type === 'task.finished' || event.type === 'task.failed')
		board.set(event.source, {
			...entry,
			state: event.type === 'task.finished' ? 'done' : 'failed',
			endedAt: event.ts,
		});
	if (event.type === 'task.stopped') board.delete(event.source);
}
