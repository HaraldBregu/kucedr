import type { LoadURLOptions, WebContents } from 'electron';
import type { BrowserRoute } from '../../../../../shared/browser';
import { workspaceScope } from '../../../../workspaces/scope';
import { createTab } from './create';
import { free } from './free';
import { gesture } from './gesture';
import { origin } from './origin';
import { pane, type BrowserTab } from './pane';
import { place } from './place';
import { top } from './top';
import { strip } from './strip';

export function spawn(
	tab: BrowserTab,
	url: string,
	{
		background = false,
		route = tab.route,
		load,
		guest,
	}: {
		readonly background?: boolean;
		readonly route?: BrowserRoute;
		readonly load?: LoadURLOptions;
		readonly guest?: WebContents;
	} = {}
): WebContents {
	return workspaceScope.run(tab.workspace, () => {
		const tabs = strip();
		const own = free(tab);
		const partition = route === tab.route ? tab.partition : undefined;
		const opened = createTab(tab.chat, own ? undefined : tab.owner, route, partition, guest);
		opened.agent = !own && tab.agent;
		opened.opener = top(tab.view.webContents);
		opened.source = tab.id;
		if (guest?.opener) opened.family = tab.family ??= new Set(tab.scripted ? [origin(tab)] : []);
		opened.keyboard = !background && gesture(tab) && tab.view.webContents.isFocused();
		place(opened, tabs.findLastIndex((item) => item === tab || item.source === tab.id) + 1);
		if (background) tab.order = ++pane.order;
		const contents = opened.view.webContents;
		if (!guest)
			void opened.ready
				.then(async () => {
					if (!contents.isDestroyed()) await contents.loadURL(url, load);
				})
				.catch(() => undefined);
		return contents;
	});
}
