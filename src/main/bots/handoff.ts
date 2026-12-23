import type { TerminalProgram } from '../../shared/terminal';
import { editSessions } from './sessions';

const KEPT = 6;
const line = (text: string): string => text.trim().replace(/\s+/gu, ' ');

// Keeps one line per terminal session of a bot in sessions.md of its notes folder, newest first: what it was asked last,
// how its reply ended, whether its program still runs, and where the agent keeps that session, so another session can pick
// the work up when one is closed. A session that goes on replaces its own line; without entry, its line is dropped, as for
// a deleted chat.
// ponytail: the six latest sessions only, each cut short; raise KEPT if bots lose the thread.
export function noteSession(
	folder: string,
	session: string,
	entry?: {
		readonly program: TerminalProgram;
		readonly asked: string;
		readonly reply: string;
		readonly closed: boolean;
		readonly resume?: string;
		readonly transcript?: string;
	}
): void {
	const ended = entry ? line(entry.reply) : '';
	const own = entry
		? [
				`- ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC, ${entry.program}, chat ${session}: ${entry.closed ? 'closed' : 'open'}. Asked "${line(entry.asked).slice(0, 200)}". The reply ended: ${ended.length > 400 ? `…${ended.slice(-400)}` : ended}${entry.resume ? ` Its ${entry.program} session is ${entry.resume}.` : ''}${entry.transcript ? ` Transcript: ${entry.transcript}.` : ''}`,
			]
		: [];
	editSessions(folder, (lines) => [...own, ...lines.filter((item) => !item.includes(`chat ${session}:`))].slice(0, KEPT));
}
