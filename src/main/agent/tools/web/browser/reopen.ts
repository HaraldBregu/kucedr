import { currentWorkspace } from '../../../../workspaces/current';
import { closedTabs } from './closed';
import { createTab } from './create';
import { place } from './place';

export function reopen(): void {
	const { id } = currentWorkspace();
	const at = closedTabs.findLastIndex((item) => item.workspace === id);
	if (at < 0) return;
	const [closed] = closedTabs.splice(at, 1);
	const tab = createTab(closed.chat, undefined, 'direct');
	tab.pending = closed.pages;
	tab.pinned = closed.pinned;
	place(tab, closed.index);
}
