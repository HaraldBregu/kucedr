import type { Terminal } from '@xterm/xterm';

// The text of a terminal's rows from one to before another, a line wrapped over several rows as one; start: the column it
// starts at in the first row, end: the one it ends before in the last.
export function lines(term: Terminal, from: number, to: number, start = 0, end?: number): string {
	const { active } = term.buffer;
	let text = '';
	for (let at = from; at < to; at++) {
		const line = active.getLine(at);
		if (!line) break;
		if (at > from && !line.isWrapped) text += '\n';
		const wraps = active.getLine(at + 1)?.isWrapped && at + 1 < to;
		text += line.translateToString(!wraps, at === from ? start : 0, at === to - 1 ? end : undefined);
	}
	return text;
}
