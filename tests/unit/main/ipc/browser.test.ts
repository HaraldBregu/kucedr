import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-browser-ipc-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;
const mockHandlers = new Map<string, (event: object, ...args: unknown[]) => Promise<{ success: boolean; data?: unknown; error?: { message: string } }>>();
const mockDialog = { showMessageBox: jest.fn(), showSaveDialog: jest.fn(), showOpenDialog: jest.fn() };
const mockTrash = jest.fn(async (_file: string) => undefined);
const mockCopied = { text: '' };
const mockCopies = jest.fn(async (): Promise<string | undefined> => undefined);
const mockApp = Object.assign(new EventEmitter(), { getName: () => 'Kucedr', getAppPath: () => process.cwd() });

jest.mock('electron', () => {
	const { electron } = jest.requireActual<typeof import('../browser/pane')>('../browser/pane');
	return {
		...electron,
		app: mockApp,
		screen: {
			getCursorScreenPoint: () => ({ x: 0, y: 0 }),
			getDisplayMatching: () => ({ workArea: { x: 0, y: 25, width: 1440, height: 875 } }),
		},
		ipcMain: { handle: (channel: string, handler: never) => mockHandlers.set(channel, handler) },
		dialog: mockDialog,
		shell: { trashItem: mockTrash, openExternal: jest.fn() },
		ClipboardItem: class {
			constructor(readonly data: Record<string, string>) {}
		},
		clipboard: {
			write: async ([item]: { data: Record<string, string> }[]) => void (mockCopied.text = item.data['text/plain']),
			readText: async () => mockCopied.text,
			clear: () => void (mockCopied.text = ''),
		},
	};
});
jest.mock('../../../../src/main/browser/tor', () => ({ findTor: async () => '127.0.0.1:9050' }));
jest.mock('../../../../src/main/workspaces/open', () => ({ openWorkspace: jest.fn() }));
jest.mock('../../../../src/main/browser/copies', () => ({ copies: () => mockCopies() }));

import { SEARCH_ENGINES } from '../../../../src/shared/engines';
import { BrowserChannels } from '../../../../src/shared/ipc_channels_definitions';
import { closeTab } from '../../../../src/main/agent/tools/web/browser/close';
import { closedTabs } from '../../../../src/main/agent/tools/web/browser/closed';
import { createTab } from '../../../../src/main/agent/tools/web/browser/create';
import { paneDownloads, paneShown, paneTabs, paneWindows, type BrowserTab } from '../../../../src/main/agent/tools/web/browser/pane';
import { history } from '../../../../src/main/browser/history';
import { library } from '../../../../src/main/browser/library';
import { addLogins, clearLogins, listLogins, lockPasswords, primaryState, setPrimary, unlockPrimary } from '../../../../src/main/browser/passwords';
import { foundProfiles } from '../../../../src/main/browser/sources';
import { DetachedBrowser } from '../../../../src/main/browser_window';
import { BrowserIpc } from '../../../../src/main/ipc/browser';
import { phrase } from '../../../../src/main/phrase';
import { quitWork } from '../../../../src/main/quit/when';
import { currentWorkspace } from '../../../../src/main/workspaces/current';
import { closePages, openPage } from '../browser/page';
import { flush, sessions, Window, type Contents, type View } from '../browser/pane';
import { appPage } from './page';

const platform = process.platform;
const contents = (tab: BrowserTab): Contents => tab.view.webContents as unknown as Contents;
const views = new Set<unknown>();
const known = new Set<number>();
const PRIMARY = 'open sesame';
let main: Window;

function window(): Window {
	const made = new Window();
	made.webContents.navigate(appPage.url);
	known.add(made.id);
	return made;
}

async function call(channel: string, ...args: unknown[]): Promise<unknown> {
	return from(main, channel, ...args);
}

async function from(sender: Window, channel: string, ...args: unknown[]): Promise<unknown> {
	const answer = await mockHandlers.get(channel)!({ sender: sender.webContents, senderFrame: sender.webContents.mainFrame }, ...args);
	if (!answer.success) throw new Error(answer.error!.message);
	return answer.data;
}

function open(url = 'https://a.example/', route: 'direct' | 'private' = 'direct'): BrowserTab {
	const tab = createTab('chat', undefined, route);
	contents(tab).navigate(url);
	return tab;
}

const area = (tab: BrowserTab, more: object = {}) => ({ targetId: tab.id, x: 300, y: 50, width: 700, height: 600, covered: false, ...more });
const view = (tab: BrowserTab): View => tab.view as unknown as View;
const answer = (response: number): void => void mockDialog.showMessageBox.mockResolvedValue({ response });

beforeAll(() => {
	Object.defineProperty(process, 'platform', { value: 'linux' });
	jest.useFakeTimers({ now: Date.UTC(2026, 0, 1), doNotFake: ['setImmediate', 'nextTick'] });
	const windows = { has: (id: number) => known.has(id), create: ({ id }: Window) => void known.add(id) };
	const factory = { create: (options: object) => new Window(options) };
	const detached = new DetachedBrowser({ isQuitting: false } as never, factory as never, windows as never);
	new BrowserIpc().register({ windows: windows as never, apps: { has: (sender: unknown) => views.has(sender) } as never, detached }, {} as never);
});
beforeEach(() => {
	jest.spyOn(console, 'error').mockImplementation(() => undefined);
	for (const tab of paneTabs.values()) closeTab(tab);
	for (const item of [...Window.all]) item.close();
	paneShown.clear();
	closedTabs.length = 0;
	paneDownloads.length = 0;
	if (primaryState().set) {
		unlockPrimary(PRIMARY);
		setPrimary(PRIMARY, null, false);
	}
	clearLogins();
	history([], true);
	library({ bookmarks: [], search: SEARCH_ENGINES[0].url });
	mockCopied.text = '';
	jest.advanceTimersByTime(120_000);
	main = window();
});
afterEach(() => {
	jest.mocked(console.error).mockRestore();
	closePages();
});
afterAll(() => {
	jest.useRealTimers();
	Object.defineProperty(process, 'platform', { value: platform });
	fs.rmSync(root, { recursive: true, force: true });
});

it('answers only the pages of the app, on every channel', async () => {
	expect(mockHandlers.size).toBeGreaterThan(50);
	const page = window();
	page.webContents.navigate('https://evil.example/');
	const stranger = window();
	known.delete(stranger.id);
	const app = window();
	views.add(app.webContents);
	for (const [channel, handler] of mockHandlers) {
		for (const sender of [page, stranger, app])
			await expect(from(sender, channel)).rejects.toThrow(/^Privileged IPC is/);
		const framed = await handler({ sender: main.webContents, senderFrame: { url: appPage.url } });
		expect([channel, framed.error?.message]).toEqual([channel, 'Privileged IPC is restricted to the main frame.']);
	}
	views.clear();
});

describe('saved passwords', () => {
	beforeEach(() => addLogins([{ url: 'https://a.example/', username: 'sam', password: 'correct horse' }]));
	const id = (): string => listLogins()[0].id;

	it('are not shown, copied or written out where nobody can prove who they are', async () => {
		answer(1);
		for (const [channel, ...args] of [
			[BrowserChannels.passwordsReveal, id()],
			[BrowserChannels.passwordsCopy, id()],
			[BrowserChannels.passwordsExport],
		])
			await expect(call(channel, ...args)).rejects.toThrow(phrase('lockForPasswords'));
		expect(mockCopied.text).toBe('');
		expect(mockDialog.showMessageBox).not.toHaveBeenCalled();
		expect(JSON.stringify(await call(BrowserChannels.passwordsList))).not.toContain('correct horse');
	});

	it('are shown after the primary password, for one minute', async () => {
		setPrimary('', PRIMARY, false);
		await expect(call(BrowserChannels.passwordsReveal, id())).rejects.toThrow();
		await expect(call(BrowserChannels.passwordsReveal, id(), 'wrong')).rejects.toThrow();
		await expect(call(BrowserChannels.passwordsReveal, id(), PRIMARY)).resolves.toBe('correct horse');
		await expect(call(BrowserChannels.passwordsReveal, id())).resolves.toBe('correct horse');
		jest.advanceTimersByTime(60_000);
		await expect(call(BrowserChannels.passwordsReveal, id())).rejects.toThrow();
		await expect(call(BrowserChannels.passwordsReveal, 'gone', PRIMARY)).rejects.toThrow(phrase('passwordGone'));
	});

	it('leave the clipboard after thirty seconds, but not what was copied since', async () => {
		setPrimary('', PRIMARY, false);
		await expect(call(BrowserChannels.passwordsCopy, id(), PRIMARY)).resolves.toBeUndefined();
		expect(mockCopied.text).toBe('correct horse');
		await jest.advanceTimersByTimeAsync(29_000);
		expect(mockCopied.text).toBe('correct horse');
		await jest.advanceTimersByTimeAsync(1_000);
		expect(mockCopied.text).toBe('');
		await call(BrowserChannels.passwordsCopy, id(), PRIMARY);
		mockCopied.text = 'something else';
		await jest.advanceTimersByTimeAsync(30_000);
		expect(mockCopied.text).toBe('something else');
	});

	it('leave the clipboard before the app ends, also when it quits while the copy is still being counted', async () => {
		setPrimary('', PRIMARY, false);
		let counted: (() => void) | undefined;
		mockCopies.mockImplementationOnce(() => new Promise((resolve) => void (counted = () => resolve('7'))));
		const copying = call(BrowserChannels.passwordsCopy, id(), PRIMARY);
		while (!counted) await flush();
		expect(mockCopied.text).toBe('correct horse');
		mockApp.emit('before-quit');
		await Promise.all(quitWork);
		expect(mockCopied.text).toBe('');
		counted();
		await copying;
	});

	it('are written out only after a warning, for the user alone', async () => {
		setPrimary('', PRIMARY, false);
		const file = path.join(root, 'export.csv');
		mockDialog.showSaveDialog.mockResolvedValue({ canceled: false, filePath: file });
		answer(0);
		await expect(call(BrowserChannels.passwordsExport, PRIMARY)).resolves.toBe(false);
		expect(mockDialog.showSaveDialog).not.toHaveBeenCalled();
		answer(1);
		await expect(call(BrowserChannels.passwordsExport, PRIMARY)).resolves.toBe(true);
		expect(fs.readFileSync(file, 'utf8')).toContain('correct horse');
		expect(fs.statSync(file).mode & 0o777).toBe(0o600);
	});

	it('come in from a file, which goes to the bin only when the user says so', async () => {
		const file = path.join(root, 'passwords.csv');
		fs.writeFileSync(file, 'name,url,username,password\nB,https://b.example/,jo,battery\n');
		mockDialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [file] });
		answer(0);
		await expect(call(BrowserChannels.passwordsImport)).resolves.toBe(1);
		expect(mockTrash).not.toHaveBeenCalled();
		answer(1);
		await expect(call(BrowserChannels.passwordsImport)).resolves.toBe(0);
		expect(mockTrash).toHaveBeenCalledWith(file);
		mockDialog.showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] });
		await expect(call(BrowserChannels.passwordsImport)).resolves.toBeNull();
	});

	it('are all deleted only after a question', async () => {
		answer(0);
		await expect(call(BrowserChannels.passwordsClear)).resolves.toBe(false);
		expect(listLogins()).toHaveLength(1);
		answer(1);
		await expect(call(BrowserChannels.passwordsClear)).resolves.toBe(true);
		expect(listLogins()).toEqual([]);
	});

	it('are neither offered nor filled in a private tab', async () => {
		const quiet = open('https://a.example/', 'private');
		await expect(call(BrowserChannels.passwordsMatch, quiet.id)).resolves.toEqual([]);
		await expect(call(BrowserChannels.passwordsFill, quiet.id, id())).rejects.toThrow(phrase('passwordsNotHere'));
		await expect(call(BrowserChannels.passwordsMatch, open().id)).resolves.toEqual([expect.objectContaining({ username: 'sam' })]);
		await expect(call(BrowserChannels.passwordsFill, 't0', id())).rejects.toThrow(phrase('tabClosed'));
	});

	it('are filled in the tab the user was asked for once the primary password is right', async () => {
		const tab = open();
		const page = openPage('https://a.example/', '<input name="user"><input type="password" name="pass">');
		contents(tab).executeJavaScript.mockImplementation(async (code) => page.window.eval(code));
		contents(tab).executeJavaScriptInIsolatedWorld.mockImplementation((async (_world: number, [{ code }]: { code: string }[]) => page.window.eval(code)) as never);
		setPrimary('', PRIMARY, false);
		lockPasswords();
		const [login] = (await call(BrowserChannels.passwordsList)) as { id: string }[];
		await call(BrowserChannels.passwordsFill, tab.id, login.id);
		await expect(call(BrowserChannels.passwordsUnlock, 'wrong', tab.id)).rejects.toThrow();
		expect(page.document.querySelector<HTMLInputElement>('[name=pass]')!.value).toBe('');
		await call(BrowserChannels.passwordsUnlock, PRIMARY, tab.id);
		expect(page.document.querySelector<HTMLInputElement>('[name=pass]')!.value).toBe('correct horse');
	});
});

describe('what the page of the app may set', () => {
	it.each([
		{ command: 'evaluate' },
		{ command: 'close', targetId: '1' },
		{ command: 'new', route: 'free' },
		{ command: 'navigate', targetId: 't1', url: 'x'.repeat(4_097) },
	])('is no other command: %j', async (request) => {
		await expect(call(BrowserChannels.command, request)).rejects.toThrow();
		expect(paneTabs.size).toBe(0);
	});

	it('is a search engine of the list', async () => {
		await expect(call(BrowserChannels.searchSet, 'https://evil.example/?q=%s')).rejects.toThrow();
		await call(BrowserChannels.searchSet, SEARCH_ENGINES[1].url);
		expect(library().search).toBe(SEARCH_ENGINES[1].url);
	});

	it('is a connection with a usable address', async () => {
		await expect(call(BrowserChannels.connectionsSet, { tor: 'localhost', proxy: '' })).rejects.toThrow(phrase('torAddress'));
		await expect(call(BrowserChannels.connectionsSet, { tor: '', proxy: 'ftp://proxy.example:21' })).rejects.toThrow(phrase('proxyAddress'));
		await call(BrowserChannels.connectionsSet, { tor: '127.0.0.1:9050', proxy: ' socks5://proxy.example:1080 ' });
		await expect(call(BrowserChannels.connections)).resolves.toEqual({ tor: '127.0.0.1:9050', proxy: 'socks5://proxy.example:1080' });
		await call(BrowserChannels.connectionsSet, { tor: '', proxy: '' });
	});

	it('is a bookmark to a web page, once', async () => {
		const place = { url: 'https://a.example/', title: ' A ', folder: '' };
		await expect(call(BrowserChannels.bookmarksAdd, { ...place, url: 'javascript:alert(1)' })).rejects.toThrow(phrase('bookmarkWebOnly'));
		await call(BrowserChannels.bookmarksAdd, place);
		await expect(call(BrowserChannels.bookmarksAdd, place)).rejects.toThrow(phrase('bookmarkExists'));
		await call(BrowserChannels.bookmarksAdd, { url: 'https://b.example/', title: 'B' });
		await expect(call(BrowserChannels.bookmarksUpdate, 'https://b.example/', { ...place })).rejects.toThrow(phrase('bookmarkExists'));
		await expect(call(BrowserChannels.bookmarksUpdate, 'https://b.example/', { ...place, url: 'file:///a' })).rejects.toThrow(phrase('enterHttps'));
		await call(BrowserChannels.bookmarksUpdate, 'https://b.example/', { url: 'https://b.example/', title: 'Two' });
		expect(library().bookmarks).toEqual([
			{ url: 'https://a.example/', title: 'A' },
			{ url: 'https://b.example/', title: 'Two' },
		]);
	});

	it('is an import of the profiles that were found and chosen', async () => {
		const profile = path.join(root, 'profile');
		fs.mkdirSync(profile);
		fs.writeFileSync(
			path.join(profile, 'Bookmarks'),
			JSON.stringify({ roots: { bar: { name: '', children: [{ name: 'x', url: 'https://x.example/' }] } } })
		);
		foundProfiles.set('found', profile);
		const chosen = { bookmarks: true, history: true, settings: true, signIns: true };
		await expect(call(BrowserChannels.importData, { ...chosen, sources: ['other'] })).resolves.toEqual({ bookmarks: 0, history: 0, errors: [], signIns: 0 });
		await expect(call(BrowserChannels.importData, { ...chosen, sources: ['found'] })).resolves.toEqual({ bookmarks: 1, history: 0, errors: [], signIns: 0 });
	});
});

describe('history', () => {
	it('goes one page at a time, with the closed tabs that would bring it back', async () => {
		const tab = open('https://a.example/');
		open('https://b.example/');
		await call(BrowserChannels.command, { command: 'close', targetId: tab.id });
		await call(BrowserChannels.historyDelete, 'https://a.example/');
		expect(history().map(({ url }) => url)).toEqual(['https://b.example/']);
		expect(closedTabs).toEqual([]);
	});

	it('goes whole only after a question', async () => {
		open('https://a.example/');
		answer(0);
		await expect(call(BrowserChannels.historyClear)).resolves.toBe(false);
		expect(history()).toHaveLength(1);
		answer(1);
		await expect(call(BrowserChannels.historyClear)).resolves.toBe(true);
		expect(history()).toEqual([]);
	});

	it('leaves the last copy of cleared bookmarks nowhere', async () => {
		await call(BrowserChannels.bookmarksAdd, { url: 'https://secret.example/', title: 'S' });
		await call(BrowserChannels.bookmarksAdd, { url: 'https://b.example/', title: 'B' });
		answer(1);
		await call(BrowserChannels.bookmarksClear);
		const folder = currentWorkspace().browser;
		for (const name of fs.readdirSync(folder).filter((file) => file.startsWith('library')))
			expect(fs.readFileSync(path.join(folder, name), 'utf8')).not.toContain('secret.example');
	});
});

it('clears the data of sites, and bins the old profile, only after a question', async () => {
	open();
	const site = sessions.get(currentWorkspace().partition)!;
	const old = path.join(root, 'agent-browser');
	fs.mkdirSync(path.join(old, 'Default'), { recursive: true });
	answer(0);
	await expect(call(BrowserChannels.siteDataClear)).resolves.toBe(false);
	await expect(call(BrowserChannels.agentProfileDelete)).resolves.toBe(false);
	expect(site.clearStorageData).not.toHaveBeenCalled();
	expect(mockTrash).not.toHaveBeenCalled();
	answer(1);
	await expect(call(BrowserChannels.siteDataClear)).resolves.toBe(true);
	await expect(call(BrowserChannels.agentProfileDelete)).resolves.toBe(true);
	expect([site.clearStorageData, site.clearCache, site.clearAuthCache].map((clear) => clear.mock.calls.length)).toEqual([1, 1, 1]);
	expect(mockTrash).toHaveBeenCalledWith(old);
});

it('answers a download or a sign-in question only where it belongs', async () => {
	const cancel = jest.fn();
	const id = '6f6b2f0a-6b0c-4c1e-9d53-0d3f6f6b2f0a';
	const download = { id, state: 'asking', targetId: 't1', route: 'direct', item: { cancel }, path: '', workspace: { id: 'other' } };
	paneDownloads.push(download as never);
	await call(BrowserChannels.downloadAnswer, id, 'cancel');
	expect(cancel).not.toHaveBeenCalled();
	Object.assign(download, { workspace: currentWorkspace() });
	await call(BrowserChannels.downloadAnswer, id, 'cancel');
	expect(cancel).toHaveBeenCalledTimes(1);
	paneDownloads.length = 0;
	const tab = open();
	const login = jest.fn();
	tab.login = { id: 7, origin: 'https://a.example', answer: login };
	await call(BrowserChannels.loginAnswer, tab.id, 6, { username: 'sam', password: 'x' });
	expect(login).not.toHaveBeenCalled();
	await call(BrowserChannels.loginAnswer, tab.id, 7, { username: 'sam', password: 'x' });
	expect(login).toHaveBeenCalledWith('sam', 'x');
});

describe('the page on screen', () => {
	it('takes its place in the window, and hides under a menu', async () => {
		const tab = open();
		await call(BrowserChannels.view, area(tab));
		expect(main.children).toEqual(new Set([tab.view]));
		expect(view(tab).getBounds()).toEqual({ x: 300, y: 50, width: 700, height: 600 });
		expect(view(tab).getVisible()).toBe(true);
		await call(BrowserChannels.view, area(tab, { covered: true }));
		expect(view(tab).getVisible()).toBe(false);
		await call(BrowserChannels.view, area(tab));
		await call(BrowserChannels.view, null);
		expect(view(tab).getVisible()).toBe(false);
		expect(paneShown.size).toBe(0);
	});

	it('gives way to the next tab', async () => {
		const first = open();
		const second = open('https://b.example/');
		await call(BrowserChannels.view, area(first));
		await call(BrowserChannels.view, area(second));
		expect([view(first).getVisible(), view(second).getVisible()]).toEqual([false, true]);
		expect([...paneShown.values()]).toEqual([second]);
	});

	it('stays in the window that shows it until the user goes to the other one', async () => {
		const tab = open();
		const other = window();
		await call(BrowserChannels.view, area(tab));
		await from(other, BrowserChannels.view, area(tab));
		expect(tab.host).toBe(main);
		other.focused = true;
		await from(other, BrowserChannels.view, area(tab));
		expect(tab.host).toBe(other);
		expect([...paneShown.keys()]).toEqual([other.webContents]);
	});

	it('gets the keyboard only when the user opened it, not when the assistant did', async () => {
		const tab = open();
		await call(BrowserChannels.view, area(tab));
		await flush();
		expect(contents(tab).focus).not.toHaveBeenCalled();
		await call(BrowserChannels.command, { command: 'new', chat: 'chat', url: 'b.example', focus: true });
		const opened = [...paneTabs.values()].at(-1)!;
		await call(BrowserChannels.view, area(opened));
		await flush();
		expect(contents(opened).focus).toHaveBeenCalledTimes(1);
	});
});

describe('the browser in its own window', () => {
	const own = (): Window => paneWindows.get(currentWorkspace().id) as unknown as Window;

	it('opens where the browser was, once', async () => {
		const tab = open();
		main.bounds = { x: 100, y: 40, width: 1200, height: 800 };
		await call(BrowserChannels.view, area(tab));
		await call(BrowserChannels.detach);
		expect(own().options).toMatchObject({ x: 400, y: 40, width: 700, height: 800, minWidth: 480, minHeight: 400 });
		await expect(call(BrowserChannels.state)).resolves.toMatchObject({ detached: true });
		const count = Window.all.length;
		own().minimized = true;
		await call(BrowserChannels.detach);
		expect(Window.all).toHaveLength(count);
		expect(own().restore).toHaveBeenCalled();
		expect(own().focus).toHaveBeenCalled();
	});

	it('stays on the screen when the browser was too narrow for a window at the edge', async () => {
		const tab = open();
		main.bounds = { x: 900, y: 0, width: 540, height: 300 };
		await call(BrowserChannels.view, area(tab, { width: 240 }));
		await call(BrowserChannels.detach);
		expect(own().options).toMatchObject({ x: 960, y: 25, width: 480, height: 400 });
		own().close();
		main.bounds = { x: 900, y: 600, width: 540, height: 300 };
		await call(BrowserChannels.view, area(tab, { width: 240 }));
		await call(BrowserChannels.detach);
		expect(own().options).toMatchObject({ x: 960, y: 500, width: 480, height: 400 });
	});

	it('goes back and forward with the buttons and the swipe of the mouse', async () => {
		await call(BrowserChannels.detach);
		const { entries } = own().webContents;
		entries.push({ url: 'a', title: '' }, { url: 'b', title: '' });
		own().webContents.index = 1;
		own().emit('app-command', {}, 'browser-backward');
		expect(own().webContents.index).toBe(0);
		own().emit('app-command', {}, 'browser-forward');
		expect(own().webContents.index).toBe(1);
		own().emit('swipe', {}, 'left');
		expect(own().webContents.index).toBe(0);
		own().emit('swipe', {}, 'right');
		expect(own().webContents.index).toBe(1);
	});

	it('is brought up by a page opened from the chat', async () => {
		await call(BrowserChannels.command, { command: 'new', chat: 'chat', url: 'a.example' });
		expect(own()).toBeUndefined();
		await call(BrowserChannels.detach);
		own().show.mockClear();
		await call(BrowserChannels.command, { command: 'new', chat: 'chat', url: 'b.example' });
		expect(own().show).toHaveBeenCalled();
	});

	it('gives the pages back when it closes', async () => {
		const tab = open();
		await call(BrowserChannels.detach);
		const window = own();
		window.webContents.navigate(appPage.url);
		await from(window, BrowserChannels.view, area(tab));
		expect(tab.host).toBe(window);
		window.close();
		expect(window.children.size).toBe(0);
		expect(tab.host).toBeUndefined();
		expect(contents(tab).isDestroyed()).toBe(false);
		expect(own()).toBeUndefined();
		await expect(call(BrowserChannels.state)).resolves.not.toHaveProperty('detached');
		window.webContents.close();
		await call(BrowserChannels.view, area(tab));
		expect(main.children.has(tab.view as never)).toBe(true);
		expect(view(tab).getVisible()).toBe(true);
	});
});
