import type { Terminal } from '@xterm/xterm';
import type { TerminalProgram } from '@shared/terminal';
import { platform } from '@/lib/platform';

// Pastes the clipboard's text; with only a picture in it, sends the key by which the coding agent that runs reads it from the
// clipboard itself. A shell that takes each pasted line as typed runs it at once, so several lines are only pasted once sure().
export async function paste(term: Terminal, agent: TerminalProgram | undefined, sure: (lines: number) => Promise<boolean>): Promise<void> {
	const text = await navigator.clipboard.readText();
	if (!text) {
		if (agent) term.input(agent === 'claude' && platform === 'win' ? '\x1bv' : '\x16');
		return;
	}
	const count = text.trimEnd().split('\n').length;
	if (count > 1 && !term.modes.bracketedPasteMode && !agent && !(await sure(count))) return;
	term.paste(text);
}
