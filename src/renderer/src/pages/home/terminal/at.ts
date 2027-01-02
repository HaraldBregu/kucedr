import type { Live } from './live';
import type { Block } from './track';

// The command whose rows are at a height of the window, if any.
export function at({ element, term, track }: Live, clientY: number): Block | undefined {
	const screen = element.querySelector('.xterm-screen')?.getBoundingClientRect();
	if (!screen || term.buffer.active.type === 'alternate') return undefined;
	const line = term.buffer.active.viewportY + Math.floor(((clientY - screen.top) / screen.height) * term.rows);
	const { current } = track;
	if (current && !current.output && line >= current.prompt.line) return undefined;
	return track.blocks.findLast(({ prompt }) => prompt.line <= line);
}
