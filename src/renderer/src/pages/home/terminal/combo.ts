import { platform } from '@/lib/platform';

const symbols: Record<string, string> = {
	'⌘': 'meta',
	'⌃': 'ctrl',
	'⌥': 'alt',
	'⇧': 'shift',
	'↩': 'enter',
	'←': 'arrowleft',
	'→': 'arrowright',
	'↑': 'arrowup',
	'↓': 'arrowdown',
	'−': '-',
};

// The keys of a shortcut as the app writes it, such as ⌘⇧D or Ctrl+Shift+E, joined in the order meta, ctrl, alt, shift, key.
export function combo(label: string): string {
	const keys = (platform === 'mac' ? [...label] : label.split(/\+(?!$)/)).map((key) => symbols[key] ?? key.toLowerCase());
	const key = keys.pop();
	return [...['meta', 'ctrl', 'alt', 'shift'].filter((name) => keys.includes(name)), key].join('+');
}
