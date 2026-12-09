import { externalUrl } from '../../../../external';
import { openExternal } from '../../../../handoff';
import type { BrowserTab } from './pane';
import { signin } from './signin';

export async function handoff(tab: BrowserTab): Promise<void> {
	if (tab.route !== 'direct') throw new Error('Only direct tabs open in the default browser.');
	const contents = tab.view.webContents;
	const history = contents.navigationHistory;
	const url = contents.getURL();
	const start =
		signin(url) && new URL(url).searchParams.has('client_id')
			? (history
					.getAllEntries()
					.slice(0, history.getActiveIndex())
					.reverse()
					.find((entry) => /^https?:/i.test(entry.url) && !signin(entry.url))?.url ?? tab.opener)
			: undefined;
	const target = externalUrl(start ?? url);
	if (!target) throw new Error('This page cannot be opened in the default browser.');
	await openExternal(target);
}
