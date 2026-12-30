import { BrowserWindow, shell, WebContentsView } from 'electron';
import { AppRegistry } from '../../../../src/main/apps/app_registry';
import { appsRoot } from '../../../../src/main/apps/app_root';
import { APP_RESOURCE_SCHEME, APP_SESSION_PARTITION } from '../../../../src/main/protocol';
import { setProvider } from '../../../../src/main/settings_store';
import { WindowFactory } from '../../../../src/main/window_factory';
import path from 'node:path';

jest.mock('../../../../src/main/providers/restrict', () => ({ restrictProviderPermissions: jest.fn() }));

it('keeps the application menu visible on every native window', () => {
	const contents = {
		on: jest.fn(),
		setWindowOpenHandler: jest.fn(),
	};
	const win = {
		loadFile: jest.fn(),
		setMenuBarVisibility: jest.fn(),
		webContents: contents,
	};
	(BrowserWindow as unknown as jest.Mock).mockImplementationOnce(() => win);
	const factory = new WindowFactory(undefined, new AppRegistry());

	factory.create();

	expect(BrowserWindow).toHaveBeenCalledWith(expect.objectContaining({ autoHideMenuBar: false }));
	expect(win.setMenuBarVisibility).toHaveBeenCalledWith(true);
});

it('registers an app view before loading and removes it when destroyed', async () => {
	const handlers = new Map<string, () => void>();
	const contents = {
		id: 9,
		loadURL: jest.fn(async () => undefined),
		on: jest.fn(),
		once: jest.fn((event: string, handler: () => void) => handlers.set(event, handler)),
		setWindowOpenHandler: jest.fn(),
	};
	(WebContentsView as unknown as jest.Mock).mockImplementation(() => ({ webContents: contents }));
	const registry = new AppRegistry();
	const factory = new WindowFactory(undefined, registry);

	const app = factory.createView(path.join(appsRoot(), 'draw/index.html'), 'draw');
	expect(WebContentsView).toHaveBeenCalledWith({
		webPreferences: expect.objectContaining({ partition: APP_SESSION_PARTITION }),
	});
	expect(registry.resolve(contents)).toBe('draw');
	expect(contents.loadURL).not.toHaveBeenCalled();

	await app.load();
	expect(contents.loadURL).toHaveBeenCalledWith(`${APP_RESOURCE_SCHEME}://draw/index.html`);
	handlers.get('destroyed')?.();
	expect(() => registry.resolve(contents)).toThrow('registered app views');
});

it('hands an address an app opens or goes to over to the system browser, unless it carries a stored key', () => {
	setProvider({ id: 'custom', name: 'Custom', apiKey: 'sk-provider-0123456789', baseUrl: 'https://models.example' });
	let open!: (details: { url: string }) => { action: string };
	const handlers = new Map<string, (event: { preventDefault: () => void }, url: string) => void>();
	const contents = {
		id: 10,
		once: jest.fn(),
		on: jest.fn((event: string, handler: never) => handlers.set(event, handler)),
		setWindowOpenHandler: jest.fn((handler: typeof open) => (open = handler)),
	};
	(WebContentsView as unknown as jest.Mock).mockImplementation(() => ({ webContents: contents }));
	new WindowFactory(undefined, new AppRegistry()).createView(path.join(appsRoot(), 'draw/index.html'), 'draw');
	const preventDefault = jest.fn();
	const go = (url: string): void => handlers.get('will-navigate')!({ preventDefault }, url);

	expect(open({ url: 'https://example.com/?k=sk-provider-0123456789' })).toEqual({ action: 'deny' });
	go('https://example.com/?k=sk-provider-0123456789');
	expect(preventDefault).toHaveBeenCalledTimes(1);
	expect(shell.openExternal).not.toHaveBeenCalled();

	open({ url: 'https://example.com/a' });
	go('https://example.com/b');
	expect(jest.mocked(shell.openExternal).mock.calls.map(([url]) => url)).toEqual(['https://example.com/a', 'https://example.com/b']);
});
