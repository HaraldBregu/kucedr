import { closeSync, openSync, readdirSync, readSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const HEAD = 256 * 1024;

// The Codex session a bot's terminal chat ran in, newest first: its instructions carry the chat's mark (see bot.ts), since
// the thread id Codex reports to notify is not always the one it saves. Codex keeps each session in a file under sessions,
// with the instructions near the start, under the CODEX_HOME the program runs with (home), else the app's.
// ponytail: reads the start of every session file until one matches; keep an index if there are thousands.
export function marked(mark: string, home = process.env.CODEX_HOME): string | undefined {
	const root = path.join(home ?? path.join(homedir(), '.codex'), 'sessions');
	try {
		const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
			.filter((file) => file.endsWith('.jsonl'))
			.sort()
			.reverse();
		const head = Buffer.alloc(HEAD);
		for (const file of files) {
			const descriptor = openSync(path.join(root, file), 'r');
			const read = readSync(descriptor, head, 0, HEAD, 0);
			closeSync(descriptor);
			if (head.subarray(0, read).includes(mark)) return /([0-9a-f]{8}-[0-9a-f-]{27})\.jsonl$/.exec(file)?.[1];
		}
	} catch {
		return undefined;
	}
	return undefined;
}
