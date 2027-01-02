import { BrowserWindow, clipboard, Menu, type WebContents } from 'electron';
import { LOCAL_AGENT_URL } from '../shared/schemes';
import { loadTranslations } from './i18n';
import { phrase } from './phrase';
import { getLanguage } from './settings_store';

export function setupPdfContextMenu(
	window: BrowserWindow,
	webContents: WebContents = window.webContents
): void {
	webContents.on('context-menu', (_event, params) => {
		try {
			const url = new URL(params.frameURL);
			if (
				!url.href.startsWith(LOCAL_AGENT_URL) ||
				!url.pathname.toLowerCase().endsWith('.pdf')
			) {
				return;
			}
			const filePath = decodeURIComponent(url.pathname).replace(/^\/+/, '');
			const words = loadTranslations(getLanguage(), 'menu');
			Menu.buildFromTemplate([
				{ role: 'copy', label: words.copy, enabled: Boolean(params.selectionText) },
				{ role: 'selectAll', label: words.selectAll },
				{ type: 'separator' },
				{ label: phrase('copyPath'), click: () => clipboard.writeText(filePath) },
			]).popup({ window });
		} catch {
			return;
		}
	});
}
