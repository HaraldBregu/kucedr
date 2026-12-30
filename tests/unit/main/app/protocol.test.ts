import path from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs/promises';
import { app, BrowserWindow, desktopCapturer, dialog, net, protocol, session } from 'electron';
import { AppRegistry } from '../../../../src/main/apps/app_registry';
import { appsRoot } from '../../../../src/main/apps/app_root';
import {
	APP_RESOURCE_SCHEME,
	APP_SESSION_PARTITION,
	appResourceUrl,
	registerLocalResourceProtocolHandler,
	registerLocalResourceProtocolScheme,
	isTrustedAppRendererUrl,
	setupMediaPermissionHandlers,
} from '../../../../src/main/protocol';

describe('protocol security', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		jest.spyOn(fs, 'realpath').mockImplementation(async (value) => String(value));
	});

	afterEach(() => {
		jest.restoreAllMocks();
	});

	it('denies absolute local files to app sessions', async () => {
		jest.mocked(net.fetch).mockResolvedValue(new Response('ok'));
		registerLocalResourceProtocolHandler({ error: jest.fn() });

		const mainHandler = jest.mocked(protocol.handle).mock.calls[0][1] as (
			request: Request
		) => Promise<Response>;
		const app = jest.mocked(session.fromPartition).mock.results[0].value as Electron.Session;
		const appHandler = jest.mocked(app.protocol.handle).mock.calls[0][1] as (
			request: Request
		) => Promise<Response>;
		const privatePath = '/tmp/kucedr-private.txt';
		const request = new Request(`local-resource://file${privatePath}`);

		await expect(appHandler(request)).resolves.toMatchObject({ status: 403 });
		expect(net.fetch).not.toHaveBeenCalled();

		await expect(mainHandler(request)).resolves.toMatchObject({ status: 403 });
		expect(net.fetch).not.toHaveBeenCalled();

		const mediaPath = '/tmp/kucedr-photo.png';
		const media = new Request(`local-resource://file${mediaPath}`);
		await mainHandler(media);
		expect(net.fetch).toHaveBeenCalledWith(pathToFileURL(mediaPath).toString(), {
			headers: media.headers,
		});
		expect(session.fromPartition).toHaveBeenCalledWith(APP_SESSION_PARTITION);
	});

	it('serves app resources only from the selected app folder', async () => {
		jest.mocked(net.fetch).mockResolvedValue(new Response('ok'));
		registerLocalResourceProtocolScheme();
		registerLocalResourceProtocolHandler({ error: jest.fn() });

		expect(protocol.registerSchemesAsPrivileged).toHaveBeenCalledWith(
			expect.arrayContaining([
				expect.objectContaining({
					scheme: APP_RESOURCE_SCHEME,
					privileges: expect.objectContaining({ secure: true, standard: true }),
				}),
			])
		);
		const app = jest.mocked(session.fromPartition).mock.results[0].value as Electron.Session;
		const appHandler = jest
			.mocked(app.protocol.handle)
			.mock.calls.find(([scheme]) => scheme === APP_RESOURCE_SCHEME)?.[1] as (
			request: Request
		) => Promise<Response>;
		const entry = path.join(appsRoot(), 'draw', 'index.html');
		const request = new Request(appResourceUrl(entry, 'draw'));

		await expect(appHandler(request)).resolves.toMatchObject({ status: 200 });
		expect(net.fetch).toHaveBeenCalledWith(pathToFileURL(entry).toString(), {
			headers: request.headers,
		});
		await expect(
			appHandler(new Request(`${APP_RESOURCE_SCHEME}://draw/..%2F..%2Fprivate.txt`))
		).resolves.toMatchObject({ status: 403 });
		expect(net.fetch).toHaveBeenCalledTimes(1);

		const odd = path.join(appsRoot(), 'draw', '100% done', 'a%20b.html');
		await expect(appHandler(new Request(appResourceUrl(odd, 'draw')))).resolves.toMatchObject({ status: 200 });
		expect(net.fetch).toHaveBeenLastCalledWith(pathToFileURL(odd).toString(), expect.anything());
	});

	it('keeps sensitive read and capture permissions out of app views', async () => {
		const appRegistry = new AppRegistry();
		const appContents = { id: 7, once: jest.fn() };
		appRegistry.register(appContents, 'workspace');
		const mainContents = { id: 8 };
		jest
			.mocked(BrowserWindow.fromWebContents)
			.mockImplementation((contents) =>
				contents === mainContents ? ({} as Electron.BrowserWindow) : null
			);
		setupMediaPermissionHandlers(appRegistry);
		const defaultSession = session.defaultSession;
		expect(jest.mocked(defaultSession.setDisplayMediaRequestHandler).mock.calls[0][1]).toEqual({
			useSystemPicker: false,
		});
		const check = jest.mocked(defaultSession.setPermissionCheckHandler).mock.calls[0][0];
		const mainUrl = pathToFileURL(
			path.join(app.getAppPath(), 'out/renderer/index.html')
		).toString();
		const details = {
			isMainFrame: true,
			mediaType: 'audio',
			requestingUrl: mainUrl,
			securityOrigin: 'file://',
		} as Electron.PermissionCheckHandlerHandlerDetails;

		expect(check(appContents as Electron.WebContents, 'clipboard-read', 'file://', details)).toBe(
			false
		);
		expect(
			check(appContents as Electron.WebContents, 'clipboard-sanitized-write', 'file://', details)
		).toBe(true);
		expect(check(appContents as Electron.WebContents, 'media', 'file://', details)).toBe(false);
		expect(check(mainContents as Electron.WebContents, 'media', 'file://', details)).toBe(true);
		const request = jest.mocked(defaultSession.setPermissionRequestHandler).mock.calls[0][0];
		const displayCaptureCallback = jest.fn();
		request(mainContents as Electron.WebContents, 'display-capture', displayCaptureCallback, {
			isMainFrame: true,
			requestingUrl: mainUrl,
		} as Electron.PermissionRequest);
		expect(displayCaptureCallback).toHaveBeenCalledWith(true);
		const legacyDisplayCaptureCallback = jest.fn();
		request(mainContents as Electron.WebContents, 'media', legacyDisplayCaptureCallback, {
			isMainFrame: true,
			mediaTypes: [],
			requestingUrl: mainUrl,
			securityOrigin: 'file://',
		} as Electron.MediaAccessPermissionRequest);
		expect(legacyDisplayCaptureCallback).toHaveBeenCalledWith(true);
		const appLegacyCaptureCallback = jest.fn();
		request(appContents as Electron.WebContents, 'media', appLegacyCaptureCallback, {
			isMainFrame: true,
			mediaTypes: [],
			requestingUrl: mainUrl,
			securityOrigin: 'file://',
		} as Electron.MediaAccessPermissionRequest);
		expect(appLegacyCaptureCallback).toHaveBeenCalledWith(false);
		const appCaptureCallback = jest.fn();
		request(appContents as Electron.WebContents, 'display-capture', appCaptureCallback, {
			isMainFrame: true,
			requestingUrl: mainUrl,
		} as Electron.PermissionRequest);
		expect(appCaptureCallback).toHaveBeenCalledWith(false);

		const display = jest.mocked(defaultSession.setDisplayMediaRequestHandler).mock.calls[0][0];
		const denied = jest.fn();
		display(
			{ frame: { url: pathToFileURL('/tmp/app/index.html').toString(), top: null } } as never,
			denied
		);
		expect(denied).toHaveBeenCalledWith({});
		expect(desktopCapturer.getSources).not.toHaveBeenCalled();

		jest.mocked(desktopCapturer.getSources).mockResolvedValue([{ id: 'screen:1' }] as never);
		await new Promise<void>((resolve) => {
			const frame = { url: mainUrl, webContents: mainContents } as never;
			(frame as { top: unknown }).top = frame;
			display({ frame } as never, (result) => {
				expect(result).toEqual({ video: { id: 'screen:1' } });
				resolve();
			});
		});
	});

	it('gives the microphone and the clipboard only to the main page of a window of the app, and nothing else to anyone', () => {
		const appRegistry = new AppRegistry();
		const [own, view, stray] = [{ id: 8 }, { id: 7, once: jest.fn() }, { id: 9 }];
		appRegistry.register(view, 'workspace');
		jest.mocked(BrowserWindow.fromWebContents).mockImplementation((contents) => ((contents as unknown) === stray ? null : ({} as Electron.BrowserWindow)));
		setupMediaPermissionHandlers(appRegistry);
		const check = jest.mocked(session.defaultSession.setPermissionCheckHandler).mock.calls[0][0]!;
		const request = jest.mocked(session.defaultSession.setPermissionRequestHandler).mock.calls[0][0]!;
		const page = pathToFileURL(path.join(app.getAppPath(), 'out/renderer/index.html')).toString();
		const checked = (contents: object | null, permission: string, change: object = {}, origin = 'file://'): boolean =>
			check(contents as never, permission as never, origin, { isMainFrame: true, mediaType: 'audio', requestingUrl: page, ...change } as never);
		const asked = (contents: object, permission: string, change: object = {}): boolean => {
			const callback = jest.fn();
			request(contents as never, permission as never, callback, { isMainFrame: true, mediaTypes: ['audio'], requestingUrl: page, ...change } as never);
			expect(callback).toHaveBeenCalledTimes(1);
			return callback.mock.calls[0][0];
		};

		expect([checked(own, 'media'), checked(own, 'clipboard-read'), checked(own, 'clipboard-sanitized-write'), asked(own, 'media'), asked(own, 'clipboard-read')]).toEqual([true, true, true, true, true]);
		const foreign = { requestingUrl: 'https://site.example/' };
		for (const permission of ['media', 'clipboard-read', 'clipboard-sanitized-write']) {
			expect([permission, checked(own, permission, { isMainFrame: false }), checked(own, permission, foreign, 'https://site.example'), checked(stray, permission), checked(null, permission)]).toEqual([permission, false, false, false, false]);
			expect([permission, asked(own, permission, { isMainFrame: false }), asked(own, permission, foreign), asked(stray, permission)]).toEqual([permission, false, false, false]);
		}
		expect(checked(own, 'media', { mediaType: 'unknown' })).toBe(false);
		for (const permission of ['geolocation', 'notifications', 'usb', 'fullscreen']) expect([permission, checked(own, permission), asked(own, permission)]).toEqual([permission, false, false]);
		for (const [permission, allowed] of [['fullscreen', true], ['clipboard-sanitized-write', true], ['clipboard-read', false], ['media', false]] as const) expect([permission, checked(view, permission), asked(view, permission)]).toEqual([permission, allowed, allowed]);
	});

	it('takes only the main page for the main window, also while the app is developed', () => {
		const built = (page: string): string => pathToFileURL(path.join(app.getAppPath(), 'out/renderer', page)).toString();
		expect(['index.html', 'bots.html', 'browser.html'].map((page) => isTrustedAppRendererUrl(built(page)))).toEqual([true, false, false]);
		const before = process.env.ELECTRON_RENDERER_URL;
		process.env.ELECTRON_RENDERER_URL = 'http://localhost:5173';
		try {
			const served = ['/', '/index.html?workspace=one#/home', '/bots.html', '/browser.html', '/app.html'];
			expect(served.map((page) => isTrustedAppRendererUrl(`http://localhost:5173${page}`))).toEqual([true, true, false, false, false]);
			expect(isTrustedAppRendererUrl('http://localhost:5174/')).toBe(false);
		} finally {
			if (before === undefined) delete process.env.ELECTRON_RENDERER_URL;
			else process.env.ELECTRON_RENDERER_URL = before;
		}
	});

	it('asks the user when more than one source is available', async () => {
		const appRegistry = new AppRegistry();
		const mainContents = { id: 8 };
		jest.mocked(BrowserWindow.fromWebContents).mockReturnValue({} as Electron.BrowserWindow);
		setupMediaPermissionHandlers(appRegistry);
		const display = jest
			.mocked(session.defaultSession.setDisplayMediaRequestHandler)
			.mock.calls.at(-1)?.[0];
		jest.mocked(desktopCapturer.getSources).mockResolvedValue([
			{ id: 'screen:1', name: 'Display 1' },
			{ id: 'screen:2', name: 'Display 2' },
		] as never);
		jest.mocked(dialog.showMessageBox).mockResolvedValueOnce({ response: 1 } as never);
		const callback = jest.fn();
		const frame = {
			url: pathToFileURL(path.join(app.getAppPath(), 'out/renderer/index.html')).toString(),
			webContents: mainContents,
		} as never;
		(frame as { top: unknown }).top = frame;
		display?.({ frame } as never, callback);
		await new Promise((resolve) => setImmediate(resolve));
		expect(dialog.showMessageBox).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ buttons: ['Display 1', 'Display 2', 'Cancel'] })
		);
		expect(callback).toHaveBeenCalledWith({ video: { id: 'screen:2', name: 'Display 2' } });
	});

	it('returns an empty grant for source cancellation and unavailable capture infrastructure', async () => {
		const appRegistry = new AppRegistry();
		const mainContents = { id: 8 };
		jest.mocked(BrowserWindow.fromWebContents).mockReturnValue({} as Electron.BrowserWindow);
		setupMediaPermissionHandlers(appRegistry);
		const display = jest
			.mocked(session.defaultSession.setDisplayMediaRequestHandler)
			.mock.calls.at(-1)?.[0];
		const frame = {
			url: pathToFileURL(path.join(app.getAppPath(), 'out/renderer/index.html')).toString(),
			webContents: mainContents,
		} as never;
		(frame as { top: unknown }).top = frame;
		jest.mocked(desktopCapturer.getSources).mockResolvedValue([]);
		const unavailable = jest.fn();
		display?.({ frame } as never, unavailable);
		await new Promise((resolve) => setImmediate(resolve));
		expect(unavailable).toHaveBeenCalledWith({});

		jest.mocked(desktopCapturer.getSources).mockResolvedValue([
			{ id: 'screen:1', name: 'Display 1' },
			{ id: 'screen:2', name: 'Display 2' },
		] as never);
		jest.mocked(dialog.showMessageBox).mockResolvedValueOnce({ response: 2 } as never);
		const cancelled = jest.fn();
		display?.({ frame } as never, cancelled);
		await new Promise((resolve) => setImmediate(resolve));
		expect(cancelled).toHaveBeenCalledWith({});
	});
});
