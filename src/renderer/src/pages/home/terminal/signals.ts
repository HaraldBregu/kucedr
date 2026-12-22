import type { Terminal } from '@xterm/xterm';

export interface Signals {
	// What the program calls itself, and whether it shows that it is at work.
	readonly title: (title: string, busy: boolean) => void;
	readonly bell: () => void;
	readonly notice: (text: string) => void;
	// In percent, or nothing once it is done.
	readonly progress: (percent?: number) => void;
	readonly copy: (text: string) => void;
	// Answers what a program asked its terminal.
	readonly answer: (data: string) => void;
}

// Reads what programs tell their terminal beside what they print: their title, notices, progress and texts to copy; and answers
// which terminal this is, so they use what it can do, and when the app's theme changes, which the function it gives tells them.
// A program may put a text on the clipboard but never read it.
export function signals(term: Terminal, told: Signals): (dark: boolean) => void {
	const { parser } = term;
	term.onBell(() => told.bell());
	term.onTitleChange((title) => {
		// The signs programs turn in front of their title while they work, and those they rest with.
		const [, signs, text] = /^((?:[\s\u2800-\u28ff\u25d0-\u25d3✳✶✻✽✢·●○*]|\[ [!.] \])*)(.*)$/su.exec(title) ?? ['', '', title];
		told.title(text.replace(/\p{Cc}/gu, '').trim(), /[\u2800-\u28ff\u25d0-\u25d3]/u.test(signs));
	});
	const plain = (text: string): string => text.replace(/\p{Cc}/gu, ' ').trim();
	parser.registerOscHandler(9, (data) => {
		const [, state, percent] = /^4;(\d)(?:;(\d+))?/.exec(data) ?? [];
		if (state !== undefined) told.progress(state === '1' || state === '4' ? Math.min(100, Number(percent) || 0) : undefined);
		else if (!/^\d+(?:;|$)/.test(data)) told.notice(plain(data));
		return true;
	});
	parser.registerOscHandler(777, (data) => {
		const [kind, ...parts] = data.split(';');
		if (kind === 'notify') told.notice(plain(parts.join(' ')));
		return true;
	});
	parser.registerOscHandler(52, (data) => {
		const coded = data.slice(data.indexOf(';') + 1);
		if (coded === '?') return true;
		try {
			told.copy(new TextDecoder().decode(Uint8Array.from(atob(coded), (char) => char.charCodeAt(0))));
		} catch {
			return true;
		}
		return true;
	});
	parser.registerCsiHandler({ prefix: '>', final: 'q' }, () => {
		told.answer('\x1bP>|xterm.js(6.0.0)\x1b\\');
		return true;
	});
	let tells = false;
	for (const [final, on] of [['h', true], ['l', false]] as const)
		parser.registerCsiHandler({ prefix: '?', final }, (params) => {
			if (params.includes(2031)) tells = on;
			return false;
		});
	return (dark) => {
		if (tells) told.answer(`\x1b[?997;${dark ? 1 : 2}n`);
	};
}
