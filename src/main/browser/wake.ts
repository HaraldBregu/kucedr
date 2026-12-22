import type { BrowserTab } from '../agent/tools/web/browser/pane';

export async function wake(tab: BrowserTab): Promise<void> {
	await tab.ready;
	if (!tab.pending) return;
	const contents = tab.view.webContents;
	if (contents.isDestroyed()) return;
	const { entries, index, scroll } = tab.pending;
	tab.pending = undefined;
	// Back where the user left the page, once it has loaded.
	if (scroll) contents.once('did-finish-load', () => void contents.executeJavaScript(`scrollTo(0, ${Number(scroll)})`).catch(() => undefined));
	if (tab.route === 'tor') await contents.loadURL(entries[index].url).catch(() => undefined);
	else await contents.navigationHistory.restore({ entries, index }).catch(() => undefined);
}
