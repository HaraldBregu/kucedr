import { SHORTCUTS } from '@shared/app_types';
import { platform } from '@/lib/platform';
import { combo } from './combo';
import type { Command } from './keys';

const names: Record<string, string> = {
	meta: 'Cmd',
	ctrl: 'Ctrl',
	alt: 'Alt',
	shift: 'Shift',
	arrowup: 'Up',
	arrowdown: 'Down',
	'+': 'Plus',
};

// The keys of a command as a native menu shows them, if it has any.
export function accelerator(command: Command): string | undefined {
	const shortcut = SHORTCUTS.find((item) => 'command' in item && item.command === command);
	return shortcut && combo(shortcut[platform]).split(/\+(?!$)/).map((key) => names[key] ?? key).join('+');
}
