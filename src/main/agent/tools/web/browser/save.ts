import { app, dialog } from 'electron';
import path from 'node:path';
import type { BrowserTab } from './pane';

const NAME_MAX = 100;

export async function savePage(tab: BrowserTab): Promise<void> {
	const contents = tab.view.webContents;
	const url = contents.getURL();
	if (!url) return;
	const type = (await contents.mainFrame.executeJavaScript('document.contentType')) as string;
	if (!/html|xml/.test(type)) {
		tab.wanted = url;
		contents.downloadURL(url);
		return;
	}
	const name = contents.getTitle().replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, NAME_MAX) || new URL(url).hostname;
	const options = { defaultPath: path.join(app.getPath('downloads'), `${name}.mhtml`) };
	const { filePath } = await (tab.host ? dialog.showSaveDialog(tab.host, options) : dialog.showSaveDialog(options));
	if (filePath) await contents.savePage(filePath, 'MHTML');
}
