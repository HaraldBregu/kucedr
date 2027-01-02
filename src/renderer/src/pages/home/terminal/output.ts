import type { Terminal } from '@xterm/xterm';
import { lines } from './lines';
import type { Block } from './track';

// What a command printed, as text, as far as the terminal still has it. Where the output ended in the middle of a line, zsh adds
// a sign of its own in reverse video, which is left out.
export function output(term: Terminal, { output: start, end, tail = 0 }: Block): string {
	if (!start || start.isDisposed) return '';
	const { active } = term.buffer;
	const to = end && !end.isDisposed ? end.line : active.baseY + active.cursorY;
	const text = lines(term, start.line, tail ? to + 1 : to, 0, tail || undefined).trimEnd();
	// The spaces zsh fills the sign's row with take rows of their own once the terminal is narrower.
	let at = to - 1;
	while (at > start.line && !active.getLine(at)?.translateToString(true).trim()) at--;
	const row = active.getLine(at);
	const cells = Array.from({ length: row?.length ?? 0 }, (_, x) => row?.getCell(x));
	const last = cells.findLastIndex((cell) => cell?.getChars().trim());
	// Plain spaces follow it; after a program's own text the row is empty.
	const next = cells[last + 1];
	const sign = cells[last]?.isInverse() && '%#'.includes(cells[last].getChars()) && (!next || (next.getChars() === ' ' && !next.isInverse()));
	return !tail && sign ? text.slice(0, -1) : text;
}
