import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const data = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-every-handler-'));
process.env.KUCEDR_E2E_DATA_ROOT = data;

jest.mock('electron', () => {
	const original = jest.requireActual('../../../../mocks/electron');
	return {
		...original,
		app: { ...original.app, whenReady: () => new Promise(() => undefined) },
		ipcRenderer: { invoke: jest.fn(async () => ({ success: true })), send: jest.fn(), on: jest.fn(), removeListener: jest.fn() },
		nativeTheme: { on: jest.fn(), shouldUseDarkColors: false, themeSource: 'system' },
		webFrame: { getZoomFactor: () => 1, setZoomFactor: jest.fn() },
		webUtils: { getPathForFile: jest.fn() },
	};
});
jest.mock('electron-updater', () => ({ __esModule: true, default: { autoUpdater: { on: jest.fn() } } }));
jest.mock('../../../../../src/main/plugins/plugins_watch', () => ({ watchPlugins: jest.fn() }));
jest.mock('../../../../../src/main/agent/session/session_watch', () => ({ watchSessions: jest.fn() }));

import * as electron from 'electron';
import { AppRegistry } from '../../../../../src/main/apps/app_registry';
import { registerIpcHandlers } from '../../../../../src/main/ipc/core/register_ipc_handlers';
import * as definitions from '../../../../../src/shared/ipc_channels_definitions';
import { channelKeys, preloadMethods } from '../../preload/methods';
import { appPage } from '../page';

type Answer = { success: boolean; data?: unknown; error?: { message: string } };

const OPEN = [
	'app:get-anonymous-mode',
	'app:get-available-update',
	'app:get-camera-permission',
	'app:get-chat-full-width',
	'app:get-chat-outline',
	'app:get-chat-text-size',
	'app:get-follows',
	'app:get-font',
	'app:get-icon-stroke',
	'app:get-keep-awake',
	'app:get-language',
	'app:get-launch-state',
	'app:get-microphone-input-id',
	'app:get-microphone-permission',
	'app:get-notifications-enabled',
	'app:get-screen-capture-permission',
	'app:get-sidebar-translucency',
	'app:get-sound-feedback-enabled',
	'app:get-theme',
	'app:get-theme-data',
	'app:get-tray-enabled',
	'app:get-update-channel',
	'app:get-workspace-image-model',
	'app:get-workspace-model',
	'app:get-workspace-model-options',
	'app:get-workspace-reader',
	'app:get-workspace-voice-model',
	'app:get-workspace-wide-content',
	'app:get-zoom-factor',
	'app:sandbox:status:get',
	'services:list',
	'window:get-size',
	'window:is-fullscreen',
	'window:is-maximized',
];
const OWN_DATA = [
	'app:app-store:file:delete',
	'app:app-store:file:read',
	'app:app-store:file:write',
	'app:app-store:value:delete',
	'app:app-store:value:get',
	'app:app-store:value:set',
];
const DIALOGS = ['window:confirm-delete', 'window:confirm-sign-out', 'window:confirm-switch', 'window:context-menu:show', 'window:set-size'];
const MODELS = /^(embedding|image|realtime-voice|sound|speech|stt|text|video):/;

const used: string[] = [];
const service = (name: string): unknown =>
	new Proxy(() => undefined, {
		get: (_target, key) => (typeof key === 'symbol' || key === 'then' ? undefined : service(`${name}.${key}`)),
		set: () => true,
		apply: () => void used.push(name),
	});
const logger = { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() };
const failures: unknown[] = [];
const registry = new AppRegistry();
const options = ['openMain', 'showRoute', 'openStart', 'openBots', 'openWorkspaceWindow', 'onWorkspacesChanged'];
const handlers = new Map<string, (...args: unknown[]) => Promise<Answer>>();
const listeners = new Map<string, (...args: unknown[]) => unknown>();

const caller = (url: string, id = 1) => {
	const mainFrame = { url };
	const sender = { id, mainFrame, isDestroyed: () => false, send: jest.fn(), once: jest.fn(), on: jest.fn(), removeListener: jest.fn() };
	const window = { id, webContents: sender, isDestroyed: () => false, isMaximized: () => false, isFullScreen: () => false };
	jest.mocked(electron.BrowserWindow.fromWebContents).mockReturnValue(window as never);
	return { sender, senderFrame: mainFrame };
};
const answered = async (event: unknown): Promise<string[]> => {
	const channels: string[] = [];
	for (const [channel, handler] of handlers) {
		const answer = await handler(event, 'a', 'b', 'c');
		if (!/IPC is (restricted|unavailable)|only available to/.test(answer.error?.message ?? '')) channels.push(channel);
	}
	return channels.sort();
};

beforeAll(() => {
	logger.error.mockImplementation((...args: unknown[]) => void failures.push(args));
	const known: Record<string, unknown> = { logger, appRegistry: registry, windowContextManager: { has: (id: number) => id === 1 } };
	registerIpcHandlers(
		new Proxy(known, { get: (target, key: string) => target[key] ?? service(key) }) as never,
		service('bus') as never,
		Object.fromEntries(options.map((name) => [name, () => void used.push(name)]))
	);
	for (const [channel, handler] of jest.mocked(electron.ipcMain.handle).mock.calls) handlers.set(channel, handler as never);
	for (const [channel, listener] of jest.mocked(electron.ipcMain.on).mock.calls) listeners.set(channel, listener as never);
});
beforeEach(() => {
	jest.spyOn(console, 'error').mockImplementation(() => undefined);
	used.length = 0;
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => fs.rmSync(data, { recursive: true, force: true }));

it('registers every module', () => {
	expect(failures).toEqual([]);
	expect(handlers.size).toBeGreaterThan(500);
});

it('answers every channel a window can ask on', () => {
	process.getSystemVersion = () => '15.0';
	const elsewhere = [definitions.AppChannels.refreshMicrophones, definitions.TerminalChannels.focus];
	const unused = /^recorder:(microphone|camera|screen):(start|stop|cancel|list)$/;
	for (const [name, method] of preloadMethods()) if (/\.on[A-Z]/.test(name)) method(() => undefined);
	const pushed = [...jest.mocked(electron.ipcRenderer.on).mock.calls.map(([channel]) => channel), 'agent:response', 'coding:auth:event', 'text:delta'];

	const unanswered = [...channelKeys(definitions).keys()].filter(
		(channel) => !handlers.has(channel) && !listeners.has(channel) && !unused.test(channel)
	);

	expect(unanswered.sort()).toEqual([...new Set([...pushed, ...elsewhere])].sort());
});

it('gives an app view only its own data, the models and the look of the app', async () => {
	const event = caller(appPage.url);
	registry.register(event.sender as never, 'my-app');

	const channels = await answered(event);

	expect(channels.filter((channel) => !MODELS.test(channel))).toEqual([...OPEN, ...OWN_DATA].sort());
	expect(channels.filter((channel) => MODELS.test(channel) && /:(set|save|delete|remove)\b/.test(channel))).toEqual([]);
	expect(used.filter((name) => !name.startsWith('appStorage.'))).toEqual(['agentService.sandbox.status']);
	registry.unregister(event.sender as never);
});

it('gives a page inside the app page nothing but the look of the app', async () => {
	const event = { ...caller(appPage.url), senderFrame: { url: appPage.url } };

	expect(await answered(event)).toEqual(OPEN);
	expect(used).toEqual(['agentService.sandbox.status']);
});

it('gives a window the app did not open nothing but the look of the app and its own dialogs', async () => {
	expect(await answered(caller(appPage.url, 2))).toEqual([...OPEN, ...DIALOGS].sort());
});

it('starts nothing for a page that sends without waiting for an answer', () => {
	const event = { ...caller(appPage.url), senderFrame: { url: 'https://example.com/' } };
	for (const [channel, listener] of listeners) {
		if (/^window:(minimize|maximize|close|popup-menu)$/.test(channel)) continue;
		listener(event, 'home', 'b', 'c');
	}

	expect(listeners.size).toBeGreaterThan(10);
	expect(used).toEqual([]);
});

it('answers the app page itself', async () => {
	await expect(handlers.get(definitions.AppChannels.getSelectedTheme)?.(caller(appPage.url))).resolves.toMatchObject({ success: true });
});
