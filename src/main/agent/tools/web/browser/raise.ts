import { webContents, type WebFrameMain } from 'electron';
import { driven } from './driven';
import { gesture } from './gesture';
import { tabFor } from './owner';
import { pane, type BrowserTab } from './pane';

export function raise(tab: BrowserTab, initiator: WebFrameMain): void {
	const from = tabFor(webContents.fromFrame(initiator));
	if (!from || from === tab || !(gesture(from) || driven(from))) return;
	tab.order = ++pane.order;
	if (driven(from)) tab.owner = from.owner;
	else tab.keyboard = from.view.webContents.isFocused();
}
