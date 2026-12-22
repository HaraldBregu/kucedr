import { APP_EVENTS } from '@/lib/events';
import type { Live } from './live';
import { output } from './output';
import type { Block } from './track';

const maximum = 20_000;

// Puts a command and what it printed, or its end when that is long, in the chat's message, which the user then sends.
export function ask({ term }: Live, block: Block): void {
	const text = output(term, block);
	const fence = '`'.repeat(Math.max(3, ...Array.from(text.matchAll(/`+/g), ([ticks]) => ticks.length + 1)));
	const code = block.code ? ` (exit code ${block.code})` : '';
	const detail = [`$ ${block.text}${code}`, text.slice(-maximum)].filter(Boolean).join('\n');
	window.dispatchEvent(new CustomEvent(APP_EVENTS.askChat, { detail: `${fence}\n${detail}\n${fence}\n` }));
}
