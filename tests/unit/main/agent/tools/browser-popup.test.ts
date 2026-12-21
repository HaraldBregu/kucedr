import type { BrowserTab } from '../../../../../src/main/agent/tools/web/browser/pane';
import { opens } from '../../../../../src/main/agent/tools/web/browser/opens';
import { popup } from '../../../../../src/main/agent/tools/web/browser/popup';

const mockWindows: { options: Record<string, unknown>; contents: Record<string, jest.Mock>; once: jest.Mock }[] = [];

jest.mock('electron', () => ({
	BrowserWindow: Object.assign(
		jest.fn().mockImplementation((options: Record<string, unknown>) => {
			const window = {
				options,
				contents: { setWebRTCIPHandlingPolicy: jest.fn(), setWindowOpenHandler: jest.fn(), on: jest.fn() },
				once: jest.fn(),
				get webContents() {
					return this.contents;
				},
			};
			mockWindows.push(window);
			return window;
		}),
		{ fromWebContents: () => undefined }
	),
}));
jest.mock('../../../../../src/main/privacy/state', () => ({ isPrivacyEnabled: () => false }));

const now = 1_000_000;
const allowed = {
	route: 'direct' as const,
	agent: false,
	open: false,
	touched: now - 1_000,
	top: 'https://app.example.com/login',
	url: 'https://auth.example.com/start',
};

it('allows a pop-up the user just opened on the same site or a listed sign-in provider', () => {
	expect(opens(allowed, now)).toBe(true);
	expect(opens({ ...allowed, url: 'https://accounts.google.com/o/oauth2' }, now)).toBe(true);
	expect(opens({ ...allowed, url: 'https://GitHub.com/login/oauth' }, now)).toBe(true);
	expect(opens({ ...allowed, touched: now - 5_000 }, now)).toBe(true);
});

it.each([
	['a non-direct route', { route: 'tor' as const }],
	['a tab the assistant drives', { agent: true }],
	['a second open pop-up', { open: true }],
	['no user input', { touched: undefined }],
	['input older than 5 s', { touched: now - 5_001 }],
	['plain http', { url: 'http://auth.example.com/start' }],
	['an unparsable url', { url: 'not a url' }],
	['another site', { url: 'https://tracker.example.org/start' }],
	['an unknown top page', { top: 'about:blank' }],
])('falls back to a tab for %s', (_label, change) => {
	expect(opens({ ...allowed, ...change }, now)).toBe(false);
});

it('opens the pop-up in the tab profile, denies nested pop-ups and forgets it once closed', () => {
	const tab = { view: { webContents: {} }, partition: 'persist:tab' } as unknown as BrowserTab;
	popup(tab, { width: 500 });
	const [window] = mockWindows;
	expect(window.options).toMatchObject({
		width: 500,
		webPreferences: { partition: 'persist:tab', sandbox: true, contextIsolation: true, nodeIntegration: false },
	});
	const handler = window.contents.setWindowOpenHandler.mock.calls[0][0];
	expect(handler({ url: 'https://app.example.com/again' })).toEqual({ action: 'deny' });
	const navigate = window.contents.on.mock.calls.find(([name]) => name === 'will-navigate')[1];
	const blocked = { preventDefault: jest.fn() };
	navigate(blocked, 'file:///etc/passwd');
	navigate({ preventDefault: () => { throw new Error('https was blocked'); } }, 'https://app.example.com/');
	expect(blocked.preventDefault).toHaveBeenCalled();
	expect(tab.popup).toBe(window);
	window.once.mock.calls[0][1]();
	expect(tab.popup).toBeUndefined();
});
