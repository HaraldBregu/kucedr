import { randomUUID } from 'node:crypto';
import { BrowserWindow, dialog, net } from 'electron';
import { writeFile } from 'node:fs/promises';
import { LOCAL_RESOURCE_SCHEME } from '../shared/schemes';

const PAGE_SCHEME = 'export';
const PAGE_URL = `${PAGE_SCHEME}://document/`;

export async function exportDocument(name: string, format: 'md' | 'html' | 'pdf' | 'csv', content: string): Promise<boolean> {
	const result = await dialog.showSaveDialog({ defaultPath: `${name}.${format}`, filters: [{ name: format.toUpperCase(), extensions: [format] }] });
	if (result.canceled || !result.filePath) return false;
	if (format !== 'pdf') {
		await writeFile(result.filePath, content);
		return true;
	}
	const window = new BrowserWindow({ show: false, webPreferences: { javascript: false, partition: randomUUID() } });
	const { session } = window.webContents;
	session.webRequest.onBeforeRequest(({ url }, callback) =>
		callback({ cancel: url !== PAGE_URL && !url.startsWith('data:') && !url.startsWith(`${LOCAL_RESOURCE_SCHEME}:`) })
	);
	session.protocol.handle(PAGE_SCHEME, ({ url }) =>
		url === PAGE_URL
			? new Response(content, { headers: { 'content-type': 'text/html; charset=utf-8' } })
			: new Response(null, { status: 404 })
	);
	session.protocol.handle(LOCAL_RESOURCE_SCHEME, ({ url }) => net.fetch(url));
	window.webContents.on('will-navigate', (event) => event.preventDefault());
	try {
		await window.loadURL(PAGE_URL);
		await writeFile(result.filePath, await window.webContents.printToPDF({ printBackground: true }));
	} finally {
		window.destroy();
		session.protocol.unhandle(PAGE_SCHEME);
		session.protocol.unhandle(LOCAL_RESOURCE_SCHEME);
	}
	return true;
}
