import { SHORTCUTS } from '@shared/app_types';
import { platform } from '@/lib/platform';
import { combo } from './combo';

type Listed = Extract<(typeof SHORTCUTS)[number], { readonly command: string }>;

export type Command =
	| Listed['command']
	| 'copyAndClear'
	| 'selectAll'
	| 'left'
	| 'right'
	| 'up'
	| 'down'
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

// The shortcuts of Settings, then the further keys for the same and for what they do not list.
const commands: Record<string, Command> = {
	...Object.fromEntries(
		SHORTCUTS.filter((shortcut): shortcut is Listed => 'command' in shortcut).map((shortcut) => [combo(shortcut[platform]), shortcut.command])
	),
	escape: 'escape',
	f3: 'next',
	'shift+f3': 'previous',
	'ctrl+shift+`': 'new',
	'ctrl+shift+~': 'new',
	...(platform === 'mac'
		? {
				'meta+a': 'selectAll',
				'meta+=': 'zoomIn',
				'meta+shift++': 'zoomIn',
				'meta+alt+arrowleft': 'left',
				'meta+alt+arrowright': 'right',
				'meta+alt+arrowup': 'up',
				'meta+alt+arrowdown': 'down',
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
				'ctrl+shift+v': 'paste',
				'ctrl+=': 'zoomIn',
				'ctrl+shift++': 'zoomIn',
				'ctrl+alt+arrowleft': 'left',
				'ctrl+alt+arrowright': 'right',
				'ctrl+alt+arrowup': 'up',
				'ctrl+alt+arrowdown': 'down',
				'alt+c': 'case',
				'alt+w': 'word',
				'alt+r': 'regex',
				'shift+pageup': 'pageUp',
				'shift+pagedown': 'pageDown',
				...(platform === 'win'
					? {
							'ctrl+c': 'copyAndClear',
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

// The binding of a key press, if the terminal has one. Letters are read from the physical key under Option, which types another
// character, and on a keyboard without them; digits always, and brackets with Shift, which turns them into symbols.
export function binding(event: KeyboardEvent): Binding | undefined {
	const { code, key } = event;
	const name = /^Digit\d$/.test(code)
		? code.slice(5)
		: event.shiftKey && /^Bracket(?:Left|Right)$/.test(code)
			? code === 'BracketLeft'
				? '['
				: ']'
			: /^Key[A-Z]$/.test(code) && (event.altKey || !/^[ -~]$/.test(key))
				? code.slice(3).toLowerCase()
				: key.toLowerCase();
	const pressed = [event.metaKey && 'meta', event.ctrlKey && 'ctrl', event.altKey && 'alt', event.shiftKey && 'shift', name].filter(Boolean).join('+');
	if (pressed in sends) return { send: sends[pressed] };
	if (pressed in commands) return { command: commands[pressed] };
	return undefined;
}
