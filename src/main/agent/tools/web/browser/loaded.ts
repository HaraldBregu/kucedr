import { setTimeout as delay } from 'node:timers/promises';
import type { BrowserTab } from './pane';

const LOAD_WAIT_MS = 15_000;
const TOR_LOAD_WAIT_MS = 60_000;

export async function loaded(tab: BrowserTab, signal?: AbortSignal): Promise<void> {
	const contents = tab.view.webContents;
	if (!contents.getURL()) throw new Error('This tab has no page yet. Use action "navigate" with a url first.');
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
