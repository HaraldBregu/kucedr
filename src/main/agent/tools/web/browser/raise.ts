import { webContents, type WebFrameMain } from 'electron';
import { gesture } from './gesture';
import { tabFor } from './owner';
import { pane, type BrowserTab } from './pane';

export function raise(tab: BrowserTab, initiator: WebFrameMain): void {
	const from = tabFor(webContents.fromFrame(initiator));
	if (!from || from === tab || !gesture(from)) return;
	tab.order = ++pane.order;
	tab.keyboard = from.view.webContents.isFocused();
}
