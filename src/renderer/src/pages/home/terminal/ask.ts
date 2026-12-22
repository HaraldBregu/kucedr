import { APP_EVENTS } from '@/lib/events';
import type { Live } from './live';
import { output } from './output';
import type { Block } from './track';

const maximum = 20_000;

// Puts a command and what it printed, or without one the selected text, in the chat's message, which the user then sends; of a
// long text its end.
export function ask({ term }: Live, block?: Block): void {
	const text = block ? output(term, block) : term.getSelection();
	const fence = '`'.repeat(Math.max(3, ...Array.from(text.matchAll(/`+/g), ([ticks]) => ticks.length + 1)));
	const command = block && `$ ${block.text}${block.code ? ` (exit code ${block.code})` : ''}`;
	const detail = [command, text.slice(-maximum)].filter(Boolean).join('\n');
	window.dispatchEvent(new CustomEvent(APP_EVENTS.askChat, { detail: `${fence}\n${detail}\n${fence}\n` }));
}
