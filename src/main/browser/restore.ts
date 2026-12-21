import path from 'node:path';
import { VaultError } from '../vault/error';
import { readSealed } from '../vault/read';
import { createTab } from '../agent/tools/web/browser/create';
import { pane, paneEvents } from '../agent/tools/web/browser/pane';
import { currentWorkspace } from '../workspaces/current';
import { aside } from './aside';
import { getReopenTabs } from '../settings_store';
import { BROWSER_FILES } from './stores';

export function restoreTabs(): void {
	if (!getReopenTabs()) return;
	const file = path.join(currentWorkspace().browser, BROWSER_FILES.tabs);
	try {
		const saved = JSON.parse(readSealed(file)) as {
			tabs: {
				chat: string;
				agent?: boolean;
				pinned?: boolean;
				icon?: string;
				order: number;
				entries: { url: string; title: string }[];
				index: number;
				scroll?: number;
			}[];
		};
		for (const item of saved.tabs) {
			const tab = createTab(item.chat, undefined, 'direct');
			tab.agent = item.agent === true;
			tab.pinned = item.pinned;
			tab.icon = item.icon;
			tab.pending = { entries: item.entries, index: item.index, scroll: item.scroll };
			tab.order = item.order;
			pane.order = Math.max(pane.order, item.order);
		}
	} catch (error) {
		if (!(error instanceof VaultError)) aside(file);
	}
	paneEvents.emit('change');
}
