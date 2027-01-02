import type { Terminal } from '@xterm/xterm';
import { output } from './output';
import type { Block } from './track';

// A command and what it printed, as text.
export function whole(term: Terminal, block: Block): string {
	return [block.text, output(term, block)].filter(Boolean).join('\n');
}
