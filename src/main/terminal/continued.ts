import { closeSync, fstatSync, openSync, readSync } from 'node:fs';

const TAIL = 1024 * 1024;

export function continued(file: string, ended: number): boolean {
	let opened: number | undefined;
	try {
		opened = openSync(file, 'r');
		const { size } = fstatSync(opened);
		const tail = Buffer.alloc(Math.min(size, TAIL));
		readSync(opened, tail, 0, tail.length, size - tail.length);
		return tail
			.toString('utf8')
			.split('\n')
			.some((line) => line.includes('"content":"Stop hook feedback:') && Date.parse(/"timestamp":"([^"]+)"/.exec(line)?.[1] ?? '') >= ended);
	} catch {
		return false;
	} finally {
		if (opened !== undefined) closeSync(opened);
	}
}
