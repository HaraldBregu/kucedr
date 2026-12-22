import type { Terminal } from '@xterm/xterm';

// Changes a terminal's size to cols by resize(). In a narrower one lines take more rows, and of those that then go past the
// scrollback xterm counts too many, which moves the marks of every command; so there is room for all of them until it is done.
export function room(term: Terminal, cols: number, resize: () => void): void {
	const { scrollback = 0 } = term.options;
	if (cols < term.cols) term.options.scrollback = scrollback * (Math.ceil(term.cols / cols) + 1);
	resize();
	term.options.scrollback = scrollback;
}
