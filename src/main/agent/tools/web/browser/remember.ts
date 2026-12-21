import { trail } from '../../../../browser/trail';
import { isAnonymous } from '../../../session/session_is_anonymous';
import { closedTabs } from './closed';
import type { BrowserTab } from './pane';
import { strip } from './strip';

const CLOSED_MAX = 25;

export function remember(tab: BrowserTab): void {
	if (tab.chat === undefined || tab.route !== 'direct' || isAnonymous(tab.workspace.sessions, tab.chat)) return;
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
