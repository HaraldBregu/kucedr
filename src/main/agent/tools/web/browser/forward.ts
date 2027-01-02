import type { BrowserWindow } from 'electron';
import type { ShortcutId } from '../../../../../shared/app_types';
import type { BrowserShortcut } from '../../../../../shared/browser';
import { BrowserChannels } from '../../../../../shared/ipc_channels_definitions';
import { leaveFullScreen } from './leave';
import { paneShown } from './pane';

const TYPED: readonly ShortcutId[] = ['browserNewTab', 'browserCloseTab', 'browserAddress', 'browserFind'];

export async function forward(host: BrowserWindow | undefined, shortcut: BrowserShortcut): Promise<void> {
	if (!host || host.isDestroyed()) return;
	const { webContents } = host;
	const tab = paneShown.get(webContents);
	if (tab?.full) await leaveFullScreen(tab);
	if (webContents.isDestroyed()) return;
	if (TYPED.includes(shortcut.id)) webContents.focus();
	webContents.send(BrowserChannels.shortcut, shortcut);
}
