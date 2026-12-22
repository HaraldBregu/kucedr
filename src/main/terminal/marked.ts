import { closeSync, openSync, readdirSync, readSync, statSync } from 'node:fs';
import path from 'node:path';
import { codexHome } from '../shared/codex_home';

const HEAD = 256 * 1024;

// The Codex session a bot's terminal chat ran in, newest first: its instructions carry the chat's mark (see bot.ts), since
// the thread id Codex reports to notify is not always the one it saves. Codex keeps each session in a file under sessions,
// with the instructions near the start, under the CODEX_HOME the program runs with (home), else the app's. The chat's subagents
// and side chats, which get the same instructions, are left out. since: only a session written after that time.
// ponytail: reads the start of every session file until one matches; keep an index if there are thousands.
export function marked(mark: string, home = process.env.CODEX_HOME, since = 0): { readonly id: string; readonly file: string } | undefined {
	const root = path.join(codexHome(home), 'sessions');
	try {
		const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
			.filter((file) => file.endsWith('.jsonl'))
			.sort()
			.reverse();
		const head = Buffer.alloc(HEAD);
		for (const name of files) {
			const file = path.join(root, name);
			if (since && statSync(file).mtimeMs < since) return undefined;
			const descriptor = openSync(file, 'r');
			const read = readSync(descriptor, head, 0, HEAD, 0);
			closeSync(descriptor);
			const start = head.subarray(0, read);
			if (!start.includes(mark) || /"thread_source":"(?!user")/.test(start.toString('latin1'))) continue;
			const id = /([0-9a-f]{8}-[0-9a-f-]{27})\.jsonl$/.exec(name)?.[1];
			return id ? { id, file } : undefined;
		}
	} catch {
		return undefined;
	}
	return undefined;
}
