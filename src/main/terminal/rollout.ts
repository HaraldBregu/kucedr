import { closeSync, fstatSync, openSync, readSync } from 'node:fs';

const TAIL = 64 * 1024;

// How the last turn in a Codex session's file ended when its notify does not tell: on an error, or stopped by the user when there
// is none. Undefined while a turn runs, or once one ended with a reply.
export function rolloutEnd(file: string): { readonly at: number; readonly error?: string } | undefined {
	try {
		const descriptor = openSync(file, 'r');
		const { size } = fstatSync(descriptor);
		const tail = Buffer.alloc(Math.min(size, TAIL));
		readSync(descriptor, tail, 0, tail.length, size - tail.length);
		closeSync(descriptor);
		const line = tail.toString('utf8').split('\n').findLast((item) => /"type":"(?:task_started|task_complete|turn_aborted)"/.test(item));
		if (!line) return undefined;
		const { timestamp, payload } = JSON.parse(line) as { timestamp: string; payload: { type: string; error?: { message?: string } } };
		const error = payload.error && (payload.error.message || 'unknown');
		if (!error && payload.type !== 'turn_aborted') return undefined;
		return { at: Date.parse(timestamp), ...(error ? { error } : {}) };
	} catch {
		return undefined;
	}
}
