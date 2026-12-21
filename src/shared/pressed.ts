import { SHORTCUTS } from './app_types';
import type { BrowserShortcut } from './browser';

const SIGNS: Record<string, string> = { '+': 'plus', '=': 'plus', '-': '-', _: '-' };

export function pressed(
	input: {
		readonly key: string;
		readonly code: string;
		readonly control: boolean;
		readonly meta: boolean;
		readonly shift: boolean;
		readonly alt: boolean;
	},
	mac: boolean
): (BrowserShortcut & { readonly target: 'tab' | 'page' }) | undefined {
	const sign = SIGNS[input.key];
	const digit = sign ? undefined : /^(?:Digit|Numpad)(\d)$/.exec(input.code)?.[1];
	const combo = [
		input.control && 'ctrl',
		input.meta && 'cmd',
		input.alt && 'alt',
		input.shift && !sign && 'shift',
		sign ?? (digit && digit !== '0' ? 'digit' : (digit ?? input.key.toLowerCase())),
	]
		.filter(Boolean)
		.join('+');
	for (const shortcut of SHORTCUTS)
		if (
			shortcut.area === 'browser' &&
			'accelerator' in shortcut &&
			shortcut.accelerator.toLowerCase().replace('cmdorctrl', mac ? 'cmd' : 'ctrl') === combo
		)
			return { id: shortcut.id, target: shortcut.target, ...(digit ? { digit: Number(digit) } : {}) };
	return undefined;
}
