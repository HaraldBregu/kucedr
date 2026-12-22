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
	const last = row && Array.from({ length: row.length }, (_, x) => row.getCell(x)).findLast((cell) => cell?.getChars().trim());
	return !tail && last?.isInverse() && '%#'.includes(last.getChars()) ? text.slice(0, -1) : text;
}
