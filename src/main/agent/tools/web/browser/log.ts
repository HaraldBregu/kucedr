import { dialog } from 'electron';
import { logCase } from '../../../../case/log';
import type { PaneDownload } from './pane';
import { words } from './words';

export function logDownload({ file, site, sha256, workspace }: PaneDownload): void {
	try {
		logCase('download', { file, site, sha256 }, workspace);
	} catch (error) {
		void dialog.showMessageBox({
			type: 'error',
			message: words().unlogged,
			detail: `${file}\n\n${error instanceof Error ? error.message : String(error)}`,
		});
	}
}
