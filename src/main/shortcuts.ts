import type { BrowserWindow } from 'electron';
import { AppChannels, TerminalChannels } from '../shared/ipc_channels_definitions';
import { SHORTCUTS, type ShortcutId } from '../shared/app_types';

interface KeyCombo {
	key: string;
	ctrl: boolean;
	meta: boolean;
	shift: boolean;
	alt: boolean;
}

// The shortcuts a terminal has a use of its own for on macOS: find, split right and split down.
const TERMINAL_KEYS: ReadonlySet<ShortcutId> = new Set(['commandMenu', 'chatHistory', 'dictate']);

interface ShortcutBinding {
	id: ShortcutId;
	combo: KeyCombo;
}

function parseAccelerator(accelerator: string, isMac: boolean): KeyCombo {
	const parts = accelerator.split('+').map((p) => p.trim().toLowerCase());
	const key = parts[parts.length - 1];
	const mods = parts.slice(0, -1);

	const hasCmdOrCtrl = mods.includes('cmdorctrl') || mods.includes('commandorcontrol');

	return {
		key,
		ctrl: mods.includes('ctrl') || mods.includes('control') || (!isMac && hasCmdOrCtrl),
		meta:
			mods.includes('cmd') ||
			mods.includes('command') ||
			mods.includes('meta') ||
			(isMac && hasCmdOrCtrl),
		shift: mods.includes('shift'),
		alt: mods.includes('alt') || mods.includes('option'),
	};
}

/**
 * Registers app-level keyboard shortcuts on each BrowserWindow via
 * `before-input-event`. When a registered combo is pressed inside a focused
 * window, the matching ShortcutId is forwarded to the renderer on
 * `app:shortcut`.
 *
 * Works across application windows without depending on the application menu.
 *
 * While a terminal has the focus its own keys come first: on macOS the few combos it uses too, elsewhere all of them, as
 * Ctrl with a letter belongs to the program in it.
 */
export class ShortcutManager {
	private readonly bindings: ShortcutBinding[];
	private readonly isMac = process.platform === 'darwin';

	constructor() {
		const { isMac } = this;
		this.bindings = SHORTCUTS.filter(
			(shortcut): shortcut is (typeof SHORTCUTS)[number] & { target: 'renderer'; accelerator: string } =>
				'target' in shortcut && shortcut.target === 'renderer' && 'accelerator' in shortcut
		).map(({ id, accelerator }) => ({ id, combo: parseAccelerator(accelerator, isMac) }));
	}

	attach(win: BrowserWindow): void {
		let terminal = false;
		win.webContents.ipc.on(TerminalChannels.focus, (_event, focused: unknown) => {
			terminal = focused === true;
		});
		win.webContents.on('did-start-navigation', ({ isMainFrame, isSameDocument }) => {
			if (isMainFrame && !isSameDocument) terminal = false;
		});
		win.webContents.on('before-input-event', (event, input) => {
			if (input.type !== 'keyDown' || input.isAutoRepeat) return;
			const match = this.findMatch(input);
			if (!match || (terminal && (!this.isMac || TERMINAL_KEYS.has(match.id)))) return;
			event.preventDefault();
			win.webContents.send(AppChannels.shortcut, match.id);
		});
	}

	private findMatch(input: Electron.Input): ShortcutBinding | undefined {
		const key = input.key.toLowerCase();
		return this.bindings.find(
			({ combo }) =>
				key === combo.key &&
				input.control === combo.ctrl &&
				input.meta === combo.meta &&
				input.shift === combo.shift &&
				input.alt === combo.alt
		);
	}
}
