import type { WebContents } from 'electron';
import { paneTabs, type BrowserTab } from './pane';

export function closeTab(tab: BrowserTab): void {
	paneTabs.delete(tab.id);
	if (tab.host && !tab.host.isDestroyed()) tab.host.contentView.removeChildView(tab.view);
	const contents: WebContents | undefined = tab.view.webContents;
	if (contents && !contents.isDestroyed()) contents.close();
}
