import { app, type DownloadItem, type Event, type WebContents } from 'electron';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, mkdirSync } from 'node:fs';
import path from 'node:path';
import type { BrowserRoute } from '../../../../../shared/browser';
import { logCase } from '../../../../case/log';
import { block } from './block';
import { closeTab } from './close';
import { discardDownload } from './discard';
import { finishDownload } from './finish';
import { tabFor } from './owner';
import { paneDownloads, paneEvents, paneTabs, type PaneDownload } from './pane';
import { answerDownload } from './release';

const ASKING_MAX = 5;

// A download goes to a holding folder, paused, and reaches Downloads only when the user agrees
// in the pane, whoever started it, or picked it from the page's own menu. A small file can arrive
// before the answer; it then waits in the holding folder. Tor tabs never download.
export function holdDownload(event: Event, item: DownloadItem, contents: WebContents, route: BrowserRoute): void {
	const parent = [...paneTabs.values()].find((owner) => owner.popup?.webContents === contents);
	const { popup } = parent ?? {};
	if (popup && contents.mainFrame.url === '') setImmediate(() => popup.isDestroyed() || popup.close());
	const opened = parent ?? tabFor(contents);
	const source = opened?.view.webContents.mainFrame.url === '' ? paneTabs.get(opened.source ?? '') : undefined;
	const tab = source?.partition === opened?.partition ? source : opened;
	if (opened && opened !== tab) setImmediate(() => closeTab(opened));
	if (!tab || route === 'tor') {
		event.preventDefault();
		if (tab) block(tab, item.getURL(), 'download');
		return;
	}
	const site = URL.canParse(item.getURL()) ? new URL(item.getURL()).host : '';
	const wanted = item.getURLChain()[0] === tab.wanted;
	if (wanted) tab.wanted = undefined;
	const waiting = paneDownloads.filter(
		(other) =>
			other.state === 'asking' &&
			(other.targetId === tab.id || (site && other.site === site && other.workspace.id === tab.workspace.id))
	);
	if (!wanted && waiting.length >= ASKING_MAX) {
		event.preventDefault();
		block(tab, item.getURL(), 'download');
		return;
	}
	const folder = path.join(app.getPath('temp'), 'kucedr-downloads', randomUUID());
	mkdirSync(folder, { recursive: true });
	const file = path.basename(item.getFilename()) || 'download';
	item.setSavePath(path.join(folder, file));
	item.pause();
	const download: PaneDownload = {
		id: randomUUID(),
		targetId: tab.id,
		route,
		workspace: tab.workspace,
		item,
		site,
		file,
		path: path.join(folder, file),
		state: 'asking',
	};
	for (const other of paneDownloads) if (other.targetId === tab.id && other.state === 'done') other.dismissed = true;
	paneDownloads.push(download);
	item.on('updated', (_event, state) => {
		if (download.state !== 'saving') return;
		if (state === 'interrupted') {
			download.state = 'failed';
			download.retry = item.canResume();
		}
		paneEvents.emit('change');
	});
	item.once('done', (_event, state) => {
		if (state !== 'completed') {
			if (state === 'cancelled') paneDownloads.splice(paneDownloads.indexOf(download), 1);
			else download.state = 'failed';
			discardDownload(download.path);
			paneEvents.emit('change');
			return;
		}
		if (download.state === 'saving') finishDownload(download);
		else download.received = true;
		// The held file is hashed as it arrives, so it can be looked up before anyone opens it.
		const hash = createHash('sha256');
		createReadStream(download.path)
			.on('data', (chunk) => hash.update(chunk))
			.on('end', () => {
				download.sha256 = hash.digest('hex');
				if (download.state === 'done')
					logCase('download', { file: download.file, site: download.site, sha256: download.sha256 }, download.workspace);
				paneEvents.emit('change');
			})
			.on('error', () => undefined);
	});
	if (wanted) answerDownload(download, 'save');
	else paneEvents.emit('change');
}
