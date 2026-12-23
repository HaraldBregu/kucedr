import { closeSync, fstatSync, openSync, readSync } from 'node:fs';

const TAIL = 1024 * 1024;

export function continued(file: string, ended: number): boolean | undefined {
	let opened: number | undefined;
	try {
		opened = openSync(file, 'r');
		const { size } = fstatSync(opened);
		const tail = Buffer.alloc(Math.min(size, TAIL));
		readSync(opened, tail, 0, tail.length, size - tail.length);
		const rows = tail.toString('utf8').split('\n');
		const all = rows.findLastIndex((row) => row.includes('"subtype":"stop_hook_summary"') && Date.parse(/"timestamp":"([^"]+)"/.exec(row)?.[1] ?? '') >= ended);
		if (all < 0) return undefined;
		const reply = rows.slice(0, all).findLastIndex((row) => row.includes('"type":"assistant"'));
		return (
			!rows[all].includes('"preventedContinuation":true') &&
			rows.slice(reply + 1, all).some((row) => row.includes('"content":"Stop hook feedback:') || (row.includes('"type":"hook_additional_context"') && row.includes('"hookEvent":"Stop"')))
		);
	} catch {
		return undefined;
	} finally {
		if (opened !== undefined) closeSync(opened);
	}
}
