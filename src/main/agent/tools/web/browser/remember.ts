import { kept } from '../../../../browser/kept';
import { trail } from '../../../../browser/trail';
import { closedTabs } from './closed';
import type { BrowserTab } from './pane';
import { strip } from './strip';

const CLOSED_MAX = 25;

export function remember(tab: BrowserTab): void {
	if (!kept(tab)) return;
	const pages = trail(tab);
	if (!pages) return;
	closedTabs.push({
		workspace: tab.workspace.id,
		chat: tab.chat,
		pinned: tab.pinned,
		index: strip().indexOf(tab),
		pages,
	});
	if (closedTabs.length > CLOSED_MAX) closedTabs.shift();
}
