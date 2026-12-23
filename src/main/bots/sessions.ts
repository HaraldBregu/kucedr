import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// Changes the lines of sessions.md in a bot's notes folder. The folder is the agents' too, so the file is written through a new,
// unguessable temporary file.
export function editSessions(folder: string, edit: (lines: string[]) => string[]): void {
	const file = path.join(folder, 'sessions.md');
	let lines: string[];
	try {
		lines = readFileSync(file, 'utf8')
			.split('\n')
			.filter((item) => item.startsWith('- '));
	} catch {
		lines = [];
	}
	const next = edit(lines);
	if (next.join('\n') === lines.join('\n')) return;
	const temporary = path.join(folder, `.sessions.${randomUUID()}.tmp`);
	try {
		writeFileSync(temporary, `# Sessions\n\nWritten by the app: one line per terminal session, newest first.\n\n${next.join('\n')}\n`, { flag: 'wx' });
		renameSync(temporary, file);
	} finally {
		rmSync(temporary, { force: true });
	}
}
