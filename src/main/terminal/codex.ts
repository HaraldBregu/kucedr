import { closeSync, openSync, readSync, statSync } from 'node:fs';

const EVERY_MS = 1_000;
const TAIL = 1024 * 1024;

// What Codex writes to its session's file: item_completed carries a message, a command or another step, turn_aborted a turn the
// user stopped, task_complete the end of one, with its last words when it had any and the error it ended on.
export interface CodexEvent {
	readonly type?: string;
	readonly turn_id?: string;
	readonly last_agent_message?: string | null;
	readonly error?: { readonly message?: string } | null;
	readonly item?: {
		readonly type?: string;
		readonly content?: readonly { readonly text?: string }[];
		readonly command?: readonly string[];
		readonly status?: string;
		readonly exit_code?: number;
		readonly aggregated_output?: string;
	};
}

// Follows a Codex session through the file Codex keeps it in, since its notify program tells only the turns that end with a reply:
// that a turn starts, is stopped or fails, and each command with its exit code, are there alone. find: the file, once the session
// has one; alive: whether the program still runs; heard: what was written since, and when. Returns how to read on at once;
// anew: from the file that is found now, as after the user started a new session in Codex.
// ponytail: the file is Codex's own and not documented; where its form changes the app hears of the turns from notify only, as before.
export function followCodex(find: () => string | undefined, alive: () => boolean, heard: (event: CodexEvent, at: number) => void): (anew?: boolean) => void {
	const since = Date.now();
	let file: string | undefined;
	let read = 0;
	let rest: Buffer = Buffer.alloc(0);
	const next = (anew = false): void => {
		if (anew) {
			file = undefined;
			rest = Buffer.alloc(0);
		}
		try {
			if (!file) {
				file = find();
				if (!file) return;
				// A long session's old turns need not be read.
				read = Math.max(0, statSync(file).size - TAIL);
			}
			const fresh = Buffer.alloc(Math.max(0, statSync(file).size - read));
			const descriptor = openSync(file, 'r');
			const count = readSync(descriptor, fresh, 0, fresh.length, read);
			closeSync(descriptor);
			read += count;
			rest = Buffer.concat([rest, fresh.subarray(0, count)]);
		} catch {
			return;
		}
		const end = rest.lastIndexOf('\n') + 1;
		const lines = rest.subarray(0, end).toString('utf8').split('\n');
		rest = rest.subarray(end);
		for (const line of lines) {
			if (!line.includes('"event_msg"')) continue;
			let entry: { timestamp?: string; type?: string; payload?: CodexEvent };
			try {
				entry = JSON.parse(line) as typeof entry;
			} catch {
				continue;
			}
			const at = Date.parse(entry.timestamp ?? '');
			if (entry.type === 'event_msg' && entry.payload && at >= since) heard(entry.payload, at);
		}
	};
	const timer = setInterval(() => (alive() ? next() : clearInterval(timer)), EVERY_MS);
	timer.unref();
	return next;
}
