import { app } from 'electron';
import { copyFileSync, existsSync, renameSync } from 'node:fs';
import path from 'node:path';
import { logCase } from '../../../../case/log';
import { discardDownload } from './discard';
import { paneEvents, type PaneDownload } from './pane';

function freePath(folder: string, name: string): string {
	const extension = path.extname(name);
	const stem = name.slice(0, name.length - extension.length);
	let candidate = path.join(folder, name);
	for (let copy = 1; existsSync(candidate); copy++) candidate = path.join(folder, `${stem} (${copy})${extension}`);
	return candidate;
}

// Moves an agreed, fully received download from its holding folder into Downloads.
export function finishDownload(download: PaneDownload): void {
	try {
		const target = freePath(app.getPath('downloads'), download.file);
		try {
			renameSync(download.path, target);
		} catch {
			copyFileSync(download.path, target);
		}
		discardDownload(download.path);
		download.path = target;
		download.file = path.basename(target);
		download.state = 'done';
	} catch {
		download.state = 'failed';
	}
	if (download.state === 'done' && download.sha256)
		logCase('download', { file: download.file, site: download.site, sha256: download.sha256 }, download.workspace);
	paneEvents.emit('change');
}
