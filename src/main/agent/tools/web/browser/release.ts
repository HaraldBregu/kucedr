import { shell } from 'electron';
import { discardDownload } from './discard';
import { finishDownload } from './finish';
import { paneDownloads, paneEvents, type PaneDownload } from './pane';

export function answerDownload(download: PaneDownload, answer: 'save' | 'cancel' | 'dismiss' | 'show'): void {
	const { item, state } = download;
	const broken = state === 'failed' && download.retry;
	if (answer === 'save' && (state === 'asking' || broken)) {
		download.state = 'saving';
		download.retry = undefined;
		if (download.received) return finishDownload(download);
		item.resume();
	} else if (answer === 'cancel' && (state === 'asking' || state === 'saving')) {
		if (download.received) {
			paneDownloads.splice(paneDownloads.indexOf(download), 1);
			discardDownload(download.path);
		} else item.cancel();
	} else if (answer === 'dismiss' && broken) {
		item.cancel();
	} else if (answer === 'dismiss' && (state === 'done' || state === 'failed')) {
		download.dismissed = true;
	} else if (answer === 'show' && state === 'done') {
		shell.showItemInFolder(download.path);
	}
	paneEvents.emit('change');
}
