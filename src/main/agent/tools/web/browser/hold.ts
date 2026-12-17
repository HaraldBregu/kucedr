import { app, type DownloadItem, type Event, type WebContents } from 'electron';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, mkdirSync } from 'node:fs';
import path from 'node:path';
import type { BrowserRoute } from '../../../../../shared/browser';
import { logCase } from '../../../../case/log';
import { block } from './block';
import { discardDownload } from './discard';
import { finishDownload } from './finish';
import { tabFor } from './owner';
import { paneEvents } from './pane';

// A download goes to a holding folder, paused, and reaches Downloads only when the user agrees
// in the pane, whoever started it. A small file can arrive before the answer; it then waits in
// the holding folder. Tor tabs never download.
export function holdDownload(event: Event, item: DownloadItem, contents: WebContents, route: BrowserRoute): void {
	const tab = tabFor(contents);
	if (!tab || route === 'tor') {
		event.preventDefault();
		if (tab) block(tab, item.getURL(), 'download');
		return;
	}
	const folder = path.join(app.getPath('temp'), 'kucedr-downloads', randomUUID());
	mkdirSync(folder, { recursive: true });
	const file = path.basename(item.getFilename()) || 'download';
	item.setSavePath(path.join(folder, file));
	item.pause();
	if (tab.download?.state === 'asking') {
		tab.download.item.cancel();
		discardDownload(tab.download.path);
	}
	const site = URL.canParse(item.getURL()) ? new URL(item.getURL()).host : '';
	tab.download = { item, path: path.join(folder, file), file, site, state: 'asking' };
	item.once('done', (_event, state) => {
		const current = tab.download;
		if (current?.item !== item) return;
		if (state !== 'completed') {
			tab.download = state === 'cancelled' ? undefined : { ...current, state: 'failed' };
			discardDownload(current.path);
			paneEvents.emit('change');
		} else if (current.state === 'saving') finishDownload(tab);
		else tab.download = { ...current, received: true };
		// The held file is hashed as it arrives, so it can be looked up before anyone opens it.
		const hash = createHash('sha256');
		createReadStream((tab.download ?? current).path)
			.on('data', (chunk) => hash.update(chunk))
			.on('end', () => {
				if (tab.download?.item !== item) return;
				tab.download = { ...tab.download, sha256: hash.digest('hex') };
				if (tab.download.state === 'done')
					logCase('download', { file: tab.download.file, site: tab.download.site, sha256: tab.download.sha256 }, tab.workspace);
				paneEvents.emit('change');
			})
			.on('error', () => undefined);
	});
	paneEvents.emit('change');
}
