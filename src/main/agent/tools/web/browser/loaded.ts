import { setTimeout as delay } from 'node:timers/promises';
import type { BrowserTab } from './pane';
import { BROWSER_TIMEOUT_MS as LOAD_WAIT_MS, TOR_TIMEOUT_MS as TOR_LOAD_WAIT_MS } from './limits';

export async function loaded(tab: BrowserTab, signal?: AbortSignal): Promise<void> {
	const contents = tab.view.webContents;
	if (!contents.getURL() && !tab.guest) throw new Error('This tab has no page yet. Use action "navigate" with a url first.');
	if (!contents.isLoadingMainFrame()) return;
	const stopped = new AbortController();
	const stop = (): void => stopped.abort();
	contents.once('did-stop-loading', stop);
	try {
		await delay(tab.route === 'tor' ? TOR_LOAD_WAIT_MS : LOAD_WAIT_MS, undefined, {
			signal: signal ? AbortSignal.any([signal, stopped.signal]) : stopped.signal,
		});
		contents.stop();
	} catch {
		signal?.throwIfAborted();
	} finally {
		contents.off('did-stop-loading', stop);
	}
}
