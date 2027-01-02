import type { BoardEntry, WorkEvent } from '../../shared/event_types';

const MAX_ENTRIES = 200;
// ponytail: the newest bot outcomes only; read further back in the event log if more is wanted.
const MAX_BOT_ENTRIES = 100;
const MAX_DETAIL = 2000;

// The first line that says something, without Markdown marks, past a heading when more follows.
const line = (text: string): string | undefined => {
	const lines = text.split('\n').map((item) => item.trim()).filter(Boolean);
	return (lines.find((item) => !item.startsWith('#')) ?? lines[0])
		?.replace(/^[#>*\-\s]+/u, '')
		.replace(/\*\*/gu, '')
		.slice(0, 200);
};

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
	if (event.type === 'bot.finished' || event.type === 'bot.failed' || event.type === 'bot.notified') {
		const { payload } = event;
		const said = (event.type === 'bot.notified' ? event.payload.message : event.payload.error)?.trim().slice(0, MAX_DETAIL);
		const text = line((event.type === 'bot.notified' ? event.payload.message : (event.payload.error ?? event.payload.report)) ?? '');
		const task = event.type === 'bot.notified' ? undefined : event.payload.taskName;
		board.set(event.id, {
			kind: 'bot',
			id: payload.bot,
			state: event.type === 'bot.failed' ? 'failed' : 'done',
			startedAt: event.ts,
			endedAt: event.ts,
			workspaceId: payload.workspaceId,
			...(payload.session ? { chatId: payload.session } : {}),
			...(payload.name ? { name: payload.name } : {}),
			...(task ? { task } : {}),
			...(text ? { text } : {}),
			...(event.type === 'bot.notified' ? { notice: true } : { durationMs: event.payload.durationMs }),
			...(said && said !== text ? { detail: said } : {}),
		});
		const bots = [...board.entries()].filter(([, item]) => item.kind === 'bot');
		for (const [key] of bots.slice(0, -MAX_BOT_ENTRIES)) board.delete(key);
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
