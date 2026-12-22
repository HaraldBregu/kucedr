import type { Terminal } from '@xterm/xterm';
import { lines } from './lines';
import type { Block } from './track';

// What was typed at a prompt, read from the terminal, for a shell that does not tell it.
export function typed(term: Terminal, { input, column }: Block): string {
	const { baseY, cursorY } = term.buffer.active;
	return input && !input.isDisposed ? lines(term, input.line, Math.max(input.line + 1, baseY + cursorY), column) : '';
}
