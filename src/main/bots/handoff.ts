import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { TerminalProgram } from '../../shared/terminal';

const KEPT = 6;
const line = (text: string): string => text.trim().replace(/\s+/gu, ' ');

// Keeps one line per terminal session of a bot in sessions.md of its notes folder, newest first: what it was asked last,
// how its reply ended, whether its program still runs, and where the agent keeps that session, so another session can pick
// the work up when one is closed. A session that goes on replaces its own line.
// ponytail: the six latest sessions only, each cut short; raise KEPT if bots lose the thread.
export function noteSession(
	folder: string,
	entry: {
		readonly session: string;
		readonly program: TerminalProgram;
		readonly asked: string;
		readonly reply: string;
		readonly closed: boolean;
		readonly resume?: string;
		readonly transcript?: string;
	}
): void {
	const file = path.join(folder, 'sessions.md');
	const ended = line(entry.reply);
	const own = `- ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC, ${entry.program}, chat ${entry.session}: ${entry.closed ? 'closed' : 'open'}. Asked "${line(entry.asked).slice(0, 200)}". The reply ended: ${ended.length > 400 ? `…${ended.slice(-400)}` : ended}${entry.resume ? ` Its ${entry.program} session is ${entry.resume}.` : ''}${entry.transcript ? ` Transcript: ${entry.transcript}.` : ''}`;
	let kept: string[] = [];
	try {
		kept = readFileSync(file, 'utf8')
			.split('\n')
			.filter((item) => item.startsWith('- ') && !item.includes(`chat ${entry.session}:`));
	} catch {
		kept = [];
	}
	const temporary = `${file}.${process.pid}.tmp`;
	writeFileSync(temporary, `# Sessions\n\nWritten by the app: one line per terminal session, newest first.\n\n${[own, ...kept].slice(0, KEPT).join('\n')}\n`);
	renameSync(temporary, file);
}
