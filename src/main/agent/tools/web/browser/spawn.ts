import type { LoadURLOptions } from 'electron';
import type { BrowserRoute } from '../../../../../shared/browser';
import { workspaceScope } from '../../../../workspaces/scope';
import { block } from './block';
import { createTab } from './create';
import { pane, type BrowserTab } from './pane';
import { place } from './place';
import { strip } from './strip';

const TABS_MAX = 50;

export function spawn(
	tab: BrowserTab,
	url: string,
	{
		background = false,
		route = tab.route,
		load,
	}: { readonly background?: boolean; readonly route?: BrowserRoute; readonly load?: LoadURLOptions } = {}
): void {
	workspaceScope.run(tab.workspace, () => {
		const tabs = strip();
		if (tabs.length >= TABS_MAX) {
			if (!tab.blocked.some((item) => item.reason === 'popup')) block(tab, url, 'popup');
			return;
		}
		const opened = createTab(tab.chat, tab.owner, route, route === tab.route ? tab.partition : undefined);
		opened.agent = tab.agent;
		opened.opener = tab.view.webContents.getURL();
		opened.source = tab.id;
		place(opened, tabs.findLastIndex((item) => item === tab || item.source === tab.id) + 1);
		if (background) tab.order = ++pane.order;
		const contents = opened.view.webContents;
		void opened.ready
			.then(async () => {
				if (!contents.isDestroyed()) await contents.loadURL(url, load);
			})
			.catch(() => undefined);
	});
}
