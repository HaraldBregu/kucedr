import { EventEmitter } from 'node:events';

const mockApp = Object.assign(new EventEmitter(), {
	getAppPath: () => process.cwd(),
	getPath: () => process.cwd(),
	isPackaged: false,
	whenReady: async () => undefined,
	quit: jest.fn(),
});
const mockFailed = jest.fn();
jest.mock('electron', () => ({ ...jest.requireActual('../../mocks/electron'), app: mockApp, dialog: { showErrorBox: mockFailed }, nativeTheme: { themeSource: 'system' } }));

const mockAnything = (): object =>
	new Proxy(jest.fn(), {
		get: (target, name) => {
			if (name === 'then' || typeof name === 'symbol' || name in target) return Reflect.get(target, name);
			const value = mockAnything();
			Object.defineProperty(target, name, { value, configurable: true });
			return value;
		},
		apply: () => mockAnything(),
		construct: () => mockAnything(),
	});
const mockModule = (own: object = {}): object =>
	new Proxy({ __esModule: true, ...own } as Record<string | symbol, unknown>, { get: (target, name) => (name === 'then' ? undefined : (target[name] ??= mockAnything())) });
const mockListeners = new Map<string, (event: { payload: unknown }) => void>();
const mockBroadcast = jest.fn();
const mockSteps: string[] = [];
const mockMenu: { onBrowse?: (id: string) => void } = {};
const mockMain = { getFocusedAppWindow: jest.fn(), showOrCreate: jest.fn() };
let mockSaved: () => void;

jest.mock('../../../src/main/bootstrap', () =>
	mockModule({
		bootstrapServices: () =>
			mockModule({ eventBus: { on: (name: string, listener: never) => mockListeners.set(name, listener), broadcast: mockBroadcast }, authService: { initialize: async () => undefined } }),
		cleanup: async () => void mockSteps.push('services ended'),
	})
);
jest.mock('../../../src/main/apps/app_index', () =>
	mockModule({
		destroyAllApps: async () => {
			mockSteps.push('app pages save');
			await new Promise<void>((resolve) => (mockSaved = resolve));
			mockSteps.push('app pages saved');
		},
	})
);
jest.mock('../../../src/main/runs', () => mockModule({ interruptRuns: () => void mockSteps.push('runs cut off') }));
jest.mock('../../../src/main/create_window', () => mockModule({ Main: jest.fn(() => new Proxy(mockMain, { get: (target, name) => Reflect.get(target, name) ?? jest.fn() })) }));
jest.mock('../../../src/main/menu', () => mockModule({ Menu: jest.fn((callbacks: object) => (Object.assign(mockMenu, callbacks), mockAnything())) }));
jest.mock('../../../src/main/tray', () => mockModule());
jest.mock('../../../src/main/set_tray_enabled', () => mockModule());
jest.mock('../../../src/main/settings_store', () => mockModule());
jest.mock('../../../src/main/keep_awake', () => mockModule());
jest.mock('../../../src/main/updater', () => mockModule());
jest.mock('../../../src/main/shared/resume', () => mockModule());
jest.mock('../../../src/main/shortcuts', () => mockModule());
jest.mock('../../../src/main/lifecycle', () => mockModule());
jest.mock('../../../src/main/protocol', () => mockModule());
jest.mock('../../../src/main/ipc/core/register_ipc_handlers', () => mockModule());
jest.mock('../../../src/main/shared/error_reporter', () => mockModule());
jest.mock('../../../src/main/shared/metrics', () => mockModule());
jest.mock('../../../src/main/backup', () => mockModule({ sweepUploads: async () => undefined }));
jest.mock('../../../src/main/agent/knowledge/rag', () => mockModule());
jest.mock('../../../src/main/workspaces/open', () => mockModule());
jest.mock('../../../src/main/agent/agent_profiles', () => mockModule());
jest.mock('../../../src/main/retention/schedule', () => mockModule());
jest.mock('../../../src/main/workspaces/sweep', () => mockModule({ sweepPartitions: async () => undefined }));
jest.mock('../../../src/main/plugins/plugins_link', () => mockModule());
jest.mock('../../../src/main/cloud/environment', () => mockModule());
jest.mock('../../../src/main/bots_window', () => mockModule());
jest.mock('../../../src/main/bots/guard', () => mockModule());
jest.mock('../../../src/main/agent/permissions/browsers', () => mockModule({ findBrowserProfiles: async () => undefined }));
jest.mock('../../../src/main/privacy/configure', () => mockModule());
jest.mock('../../../src/main/tasks', () => mockModule());
jest.mock('../../../src/main/tasks/tasks_rewrite', () => mockModule());
jest.mock('../../../src/main/vault/fresh', () => mockModule());
jest.mock('../../../src/main/vault/state', () => mockModule());
jest.mock('../../../src/main/browser/snapshot', () => mockModule());
jest.mock('../../../src/main/agent/session/session_delete_anonymous_sessions', () => mockModule());
jest.mock('../../../src/main/lock/idle', () => mockModule());
jest.mock('../../../src/main/browser/primary', () => mockModule());

import { paneWindows } from '../../../src/main/agent/tools/web/browser/pane';
import { whenQuitting } from '../../../src/main/quit/when';
import { AppChannels } from '../../../src/shared/ipc_channels_definitions';

const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

beforeAll(async () => {
	jest.spyOn(console, 'log').mockImplementation(() => undefined);
	await import('../../../src/main/runtime');
	while (!mockApp.listenerCount('activate') && !mockFailed.mock.calls.length) await settle();
	expect(mockFailed.mock.calls).toEqual([]);
});
beforeEach(() => {
	paneWindows.clear();
	mockMain.getFocusedAppWindow.mockReset();
});

it('tells every open window of the language picked in Settings', () => {
	mockListeners.get('language:changed')!({ payload: { language: 'it' } });
	expect(mockBroadcast.mock.calls).toEqual([[AppChannels.languageChanged, 'it']]);
});

it('gives a key of the Browser menu to the own window of the browser when that is in front, else to the main window', () => {
	const [browser, main] = [{ send: jest.fn() }, { send: jest.fn() }];
	let focused = true;
	paneWindows.set('shop', { isFocused: () => focused, webContents: browser } as never);
	mockMain.getFocusedAppWindow.mockReturnValue({ webContents: main });
	mockMenu.onBrowse!('browserNewTab');
	focused = false;
	mockMenu.onBrowse!('browserFind');
	expect(browser.send.mock.calls).toEqual([[AppChannels.shortcut, 'browserNewTab']]);
	expect(main.send.mock.calls).toEqual([[AppChannels.shortcut, 'browserFind']]);
});

it('lets the pages of apps save before anything else ends, and quits only once all that was started on the quit is done', async () => {
	let cleared!: () => void;
	whenQuitting(() => new Promise<void>((resolve) => (cleared = resolve)));
	const event = { preventDefault: jest.fn() };
	mockApp.emit('before-quit', event);
	await settle();
	expect(event.preventDefault).toHaveBeenCalledTimes(1);
	expect(mockSteps).toEqual(['app pages save']);
	mockSaved();
	await settle();
	expect(mockSteps).toEqual(['app pages save', 'app pages saved', 'runs cut off', 'services ended']);
	expect(mockApp.quit).not.toHaveBeenCalled();
	cleared();
	await settle();
	expect(mockApp.quit).toHaveBeenCalledTimes(1);
	mockApp.emit('before-quit', event);
	expect(event.preventDefault).toHaveBeenCalledTimes(1);
});
