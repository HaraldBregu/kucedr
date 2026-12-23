import type { MemoryService } from '../../shared/memory_types';
import { LOGGED } from '../memory/unlogged';

const KEPT = 3;
const line = (text: string): string => text.trim().replace(/\s+/gu, ' ');

// Keeps one line per chat in a bot's memory: what it was asked last, how its reply ended and the files it changed,
// so the bot's next chat starts knowing what it was doing. A chat that goes on replaces its own line; without asked, it is dropped.
// ponytail: the three latest chats only, each cut short, so they leave room for the bot's facts in its prompt; raise KEPT if bots lose the thread.
export async function logSession(
	memory: MemoryService,
	sessionId: string,
	asked: string | undefined,
	reply: string,
	files: readonly string[]
): Promise<void> {
	const source = sessionId.toLowerCase();
	const logged = (await memory.list()).filter((entry) => !entry.retiredAt && entry.fact.startsWith(LOGGED));
	const own = logged.find((entry) => entry.source === source);
	if (asked === undefined) {
		if (own) await memory.forget(own.id);
		return;
	}
	const ended = line(reply);
	const fact = `${LOGGED}${new Date().toISOString().slice(0, 10)}: asked "${line(asked).slice(0, 200)}". The reply ended: ${ended.length > 500 ? `…${ended.slice(-500)}` : ended}${files.length ? ` Changed files: ${files.slice(0, 10).join(', ')}.` : ''}`;
	if (own) await memory.update(own.id, fact);
	else await memory.remember(fact, source);
	const older = logged
		.filter((entry) => entry !== own)
		.sort((left, right) => (right.createdAt ?? '').localeCompare(left.createdAt ?? ''));
	for (const entry of older.slice(KEPT - 1)) await memory.forget(entry.id);
}
