import type { BrowserWindow } from 'electron';
import { paneTabs } from './pane';

// The pages are views of the window that shows them; taken off it before it goes, they live on for another window.
export function detachTabs(win: BrowserWindow): void {
	for (const tab of paneTabs.values()) {
		if (tab.host !== win) continue;
		tab.view.setVisible(false);
		win.contentView.removeChildView(tab.view);
		tab.host = undefined;
	}
}
