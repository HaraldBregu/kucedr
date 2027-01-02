import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BrowserWindow, shell, WebContentsView } from 'electron';
import { AppRegistry } from '../../../../src/main/apps/app_registry';
import { appsRoot } from '../../../../src/main/apps/app_root';
import { APP_RESOURCE_SCHEME } from '../../../../src/main/protocol';
import { WindowFactory } from '../../../../src/main/window_factory';

type Listener = (event: unknown, url?: string) => void;
function contents() {
	const listeners = new Map<string, Listener>();
	let open: (details: { url: string }) => { action: string } = () => ({ action: 'allow' });
	return {
		id: 1,
		on: (name: string, listener: Listener) => listeners.set(name, listener),
		once: jest.fn(),
		loadURL: jest.fn(async () => undefined),
		setWindowOpenHandler: (handler: typeof open) => (open = handler),
		goes: (url: string): boolean => {
			const preventDefault = jest.fn();
			listeners.get('will-navigate')?.({ preventDefault }, url);
			return preventDefault.mock.calls.length === 0;
		},
		frameGoes: (from: string, url: string, isMainFrame = false): boolean => {
			const preventDefault = jest.fn();
			listeners.get('will-frame-navigate')?.({ preventDefault, isMainFrame, url, frame: { url: from } });
			return preventDefault.mock.calls.length === 0;
		},
		opens: (url: string): string => open({ url }).action,
	};
}
const factory = () => new WindowFactory(undefined, new AppRegistry());
function appWindow(content = {}) {
	const web = contents();
	(BrowserWindow as unknown as jest.Mock).mockImplementationOnce(() => ({ loadFile: jest.fn(), setMenuBarVisibility: jest.fn(), webContents: web }));
	factory().create({ webPreferences: { nodeIntegration: true, contextIsolation: false, sandbox: false, webSecurity: false } }, content);
	return web;
}

beforeEach(() => jest.mocked(shell.openExternal).mockResolvedValue(undefined));

it('never lets the window of the app go to another page', () => {
	const web = appWindow();

	for (const url of ['https://example.com/', 'file:///etc/passwd', 'data:text/html,hi', 'javascript:alert(1)', 'not an address', `${APP_RESOURCE_SCHEME}://draw/index.html`])
		expect([url, web.goes(url), web.opens(url)]).toEqual([url, false, 'deny']);
	expect(shell.openExternal).not.toHaveBeenCalled();
});

it('keeps the protections of a window whatever its opener asks for', () => {
	appWindow();
	expect(jest.mocked(BrowserWindow).mock.calls[0][0]?.webPreferences).toMatchObject({ sandbox: true, nodeIntegration: false, contextIsolation: true, webSecurity: true, allowRunningInsecureContent: false });
});

it('keeps a page opened from a folder in that folder and hands web links to the browser', () => {
	const folder = path.resolve('/reports/one');
	const web = appWindow({ file: path.join(folder, 'index.html') });

	expect(web.goes(pathToFileURL(path.join(folder, 'more/two.html')).href)).toBe(true);
	expect(web.goes(pathToFileURL(path.resolve('/reports/two/index.html')).href)).toBe(false);
	expect(web.goes('https://example.com/')).toBe(false);
	expect(web.opens('mailto:a@example.com')).toBe('deny');
	expect(web.opens('file:///etc/passwd')).toBe('deny');
	expect(jest.mocked(shell.openExternal).mock.calls.map(([url]) => url)).toEqual(['https://example.com/', 'mailto:a@example.com']);
});

it('keeps an app in its own pages', () => {
	const web = contents();
	(WebContentsView as unknown as jest.Mock).mockImplementationOnce(() => ({ webContents: web }));
	factory().createView(path.join(appsRoot(), 'draw/index.html'), 'draw');

	expect(web.goes(`${APP_RESOURCE_SCHEME}://draw/second.html`)).toBe(true);
	expect(web.goes(`${APP_RESOURCE_SCHEME}://other/index.html`)).toBe(false);
	expect(web.goes('file:///etc/passwd')).toBe(false);
	expect(web.goes('https://example.com/')).toBe(false);
	expect(shell.openExternal).toHaveBeenCalledTimes(1);
});

it('keeps the frame of an app or a script from loading anything else', () => {
	const web = appWindow();

	for (const own of [`${APP_RESOURCE_SCHEME}://draw/`, 'kucedr-script://frame/']) {
		expect(web.frameGoes(own, `${own}next`)).toBe(true);
		for (const url of ['https://example.com/?stolen=1', `${APP_RESOURCE_SCHEME}://other/`, 'about:blank']) expect([url, web.frameGoes(own, url)]).toEqual([url, false]);
	}
	expect(web.frameGoes('https://video.test/embed', 'https://video.test/next')).toBe(true);
});
