export type Command =
	| 'copy'
	| 'copyAndClear'
	| 'paste'
	| 'selectAll'
	| 'clear'
	| 'splitRight'
	| 'splitDown'
	| 'find'
	| 'next'
	| 'previous'
	| 'case'
	| 'word'
	| 'regex'
	| 'lineUp'
	| 'lineDown'
	| 'pageUp'
	| 'pageDown'
	| 'top'
	| 'bottom'
	| 'escape';

export type Binding = { readonly send: string } | { readonly command: Command };

const platform = navigator.platform.startsWith('Mac') ? 'mac' : navigator.platform.startsWith('Win') ? 'win' : 'linux';

// The terminal's keybindings, keyed by the keys pressed with their modifiers in the order meta, ctrl, alt, shift.
const sends: Record<string, string> =
	platform === 'mac'
		? {
				'alt+backspace': '\x17',
				'alt+delete': '\x1bd',
				'meta+backspace': '\x15',
				'meta+arrowleft': '\x01',
				'meta+arrowright': '\x05',
				'alt+arrowleft': '\x1bb',
				'alt+arrowright': '\x1bf',
				'alt+arrowup': '\x1b[1;5A',
				'alt+arrowdown': '\x1b[1;5B',
				'ctrl+shift+2': '\x00',
				'ctrl+shift+6': '\x1e',
				'ctrl+alt+g': '\x07',
			}
		: {
				'ctrl+backspace': '\x17',
				'ctrl+delete': '\x1bd',
				'alt+arrowleft': '\x1b[1;5D',
				'alt+arrowright': '\x1b[1;5C',
				'alt+arrowup': '\x1b[1;5A',
				'alt+arrowdown': '\x1b[1;5B',
				'ctrl+shift+2': '\x00',
				'ctrl+shift+6': '\x1e',
				'ctrl+alt+g': '\x07',
			};

const commands: Record<string, Command> = {
	escape: 'escape',
	f3: 'next',
	'shift+f3': 'previous',
	...(platform === 'mac'
		? {
				'meta+c': 'copy',
				'meta+v': 'paste',
				'meta+a': 'selectAll',
				'meta+k': 'clear',
				'meta+d': 'splitRight',
				'meta+shift+d': 'splitDown',
				'meta+f': 'find',
				'meta+g': 'next',
				'meta+shift+g': 'previous',
				'meta+alt+c': 'case',
				'meta+alt+w': 'word',
				'meta+alt+r': 'regex',
				'meta+alt+pageup': 'lineUp',
				'meta+alt+pagedown': 'lineDown',
				pageup: 'pageUp',
				pagedown: 'pageDown',
				'meta+home': 'top',
				'meta+end': 'bottom',
			}
		: {
				'ctrl+shift+c': 'copy',
				'ctrl+shift+v': 'paste',
				'ctrl+f': 'find',
				'ctrl+shift+e': 'splitRight',
				'ctrl+shift+o': 'splitDown',
				'alt+c': 'case',
				'alt+w': 'word',
				'alt+r': 'regex',
				'shift+pageup': 'pageUp',
				'shift+pagedown': 'pageDown',
				...(platform === 'win'
					? {
							'ctrl+c': 'copyAndClear',
							'ctrl+v': 'paste',
							'ctrl+alt+pageup': 'lineUp',
							'ctrl+alt+pagedown': 'lineDown',
							'ctrl+home': 'top',
							'ctrl+end': 'bottom',
						}
					: {
							'ctrl+shift+arrowup': 'lineUp',
							'ctrl+shift+arrowdown': 'lineDown',
							'shift+home': 'top',
							'shift+end': 'bottom',
						}),
			}),
};

// The binding of a key press, if the terminal has one. Letters are read from the physical key under Option, which
// types another character, and digits always, as Shift turns them into symbols.
export function binding(event: KeyboardEvent): Binding | undefined {
	const name = /^Digit\d$/.test(event.code)
		? event.code.slice(5)
		: event.altKey && /^Key[A-Z]$/.test(event.code)
			? event.code.slice(3).toLowerCase()
			: event.key.toLowerCase();
	const combo = [event.metaKey && 'meta', event.ctrlKey && 'ctrl', event.altKey && 'alt', event.shiftKey && 'shift', name].filter(Boolean).join('+');
	if (combo in sends) return { send: sends[combo] };
	if (combo in commands) return { command: commands[combo] };
	return undefined;
}
