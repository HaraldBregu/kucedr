import { app, dialog } from 'electron';
import path from 'node:path';
import type { BrowserTab } from './pane';
import { top } from './top';

const NAME_MAX = 80;

export async function savePage(tab: BrowserTab): Promise<void> {
	const contents = tab.view.webContents;
	const url = top(contents);
	if (!url) return;
	const type = (await contents.mainFrame.executeJavaScript('document.contentType')) as string;
	if (!/html|xml/.test(type)) return contents.downloadURL(contents.getURL());
	const title = contents.getTitle().replace(/[\\/:*?"<>|]+/g, ' ').replace(/^[\s.]+/, '');
	const name = title.slice(0, NAME_MAX).trim() || new URL(url).hostname;
	const options = {
		defaultPath: path.join(app.getPath('downloads'), `${name}.mhtml`),
		filters: [{ name: 'MHTML', extensions: ['mhtml'] }],
	};
	const { filePath } = await (tab.host ? dialog.showSaveDialog(tab.host, options) : dialog.showSaveDialog(options));
	if (filePath) await contents.savePage(filePath, 'MHTML');
}
