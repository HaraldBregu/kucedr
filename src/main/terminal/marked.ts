import { closeSync, openSync, readdirSync, readSync, statSync } from 'node:fs';
import path from 'node:path';
import { codexHome } from '../shared/codex_home';

const HEAD = 256 * 1024;
const DAY_MS = 86_400_000;

// The Codex session a bot's terminal chat ran in, newest first, and the file Codex keeps it in: its instructions carry the
// chat's mark (see bot.ts), since the thread id Codex reports to notify is not always the one it saves. Codex keeps each session
// in a file under sessions, in a folder per day, with the instructions near the start, under the CODEX_HOME the program runs with
// (home), else the app's. Those of the chat's subagents and side chats, which get the same instructions, are left out.
// since: only a session of a program started then, which is looked for in the folders of the days from that one on.
// ponytail: without since it reads the start of every session file until one matches; keep an index if there are thousands.
export function marked(mark: string, home = process.env.CODEX_HOME, since?: number): { readonly thread: string; readonly file: string } | undefined {
	const root = path.join(codexHome(home), 'sessions');
	try {
		const days =
			since === undefined
				? ['']
				: Array.from({ length: Math.floor((Date.now() - since) / DAY_MS) + 2 }, (_, index) => {
						const day = new Date(since + index * DAY_MS);
						return path.join(String(day.getFullYear()), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0'));
					});
		const files = days
			.flatMap((day) => {
				try {
					return readdirSync(path.join(root, day), { recursive: true, encoding: 'utf8' }).map((name) => path.join(root, day, name));
				} catch {
					return [];
				}
			})
			.filter((file) => file.endsWith('.jsonl') && (since === undefined || statSync(file).mtimeMs >= since))
			.sort()
			.reverse();
		const head = Buffer.alloc(HEAD);
		for (const file of files) {
			const descriptor = openSync(file, 'r');
			const start = head.subarray(0, readSync(descriptor, head, 0, HEAD, 0));
			closeSync(descriptor);
			const thread = /([0-9a-f]{8}-[0-9a-f-]{27})\.jsonl$/.exec(file)?.[1];
			if (thread && start.includes(mark) && !/"thread_source":"(?!user")/.test(start.toString('latin1'))) return { thread, file };
		}
	} catch {
		return undefined;
	}
	return undefined;
}
