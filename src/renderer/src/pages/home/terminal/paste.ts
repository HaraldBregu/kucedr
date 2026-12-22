import type { Terminal } from '@xterm/xterm';
import type { TerminalProgram } from '@shared/terminal';

// Pastes a text without control characters, by which a copied one could end the paste early and go on as if typed. A shell that
// takes each pasted line as typed runs it at once, so there several lines are only pasted once sure(), and one without its end.
export async function paste(term: Terminal, text: string, agent: TerminalProgram | undefined, sure: (lines: number) => Promise<boolean>): Promise<void> {
	const plain = text.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\t\n]/gu, '');
	const kept = plain.replace(/\n+$/, '');
	const count = kept.split('\n').length;
	if (agent || term.modes.bracketedPasteMode) term.paste(plain);
	else if (count === 1) term.paste(kept);
	else if (await sure(count)) term.paste(plain);
}
