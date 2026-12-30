import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-tabs-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;
const mockLocked = jest.fn(() => false);
const mockExternal = jest.fn(async (_url: string) => undefined);

jest.mock('electron', () => jest.requireActual<typeof import('../../browser/pane')>('../../browser/pane').electron);
jest.mock('../../../../../src/main/browser/tor', () => ({ findTor: async () => '127.0.0.1:9050' }));
jest.mock('../../../../../src/main/lock/state', () => ({ isLocked: () => mockLocked() }));
jest.mock('../../../../../src/main/handoff', () => ({ openExternal: (url: string) => mockExternal(url) }));

import { dialog } from 'electron';
import type { BrowserRoute } from '../../../../../src/shared/browser';
import { closedTabs } from '../../../../../src/main/agent/tools/web/browser/closed';
import { closeTab } from '../../../../../src/main/agent/tools/web/browser/close';
import { command } from '../../../../../src/main/agent/tools/web/browser/command';
import { createTab } from '../../../../../src/main/agent/tools/web/browser/create';
import { forget } from '../../../../../src/main/agent/tools/web/browser/forget';
import { acted, acting, paneTabs, type BrowserTab } from '../../../../../src/main/agent/tools/web/browser/pane';
import { tabs } from '../../../../../src/main/agent/tools/web/browser/tabs';
import { words } from '../../../../../src/main/agent/tools/web/browser/words';
import { pendingAnonymous } from '../../../../../src/main/agent/session/session_pending_anonymous';
import { history } from '../../../../../src/main/browser/history';
import { restTabs } from '../../../../../src/main/browser/rest';
import { restoreTabs } from '../../../../../src/main/browser/restore';
import { saveTabs } from '../../../../../src/main/browser/snapshot';
import { wake } from '../../../../../src/main/browser/wake';
import { setReopenTabs } from '../../../../../src/main/settings_store';
import { phrase } from '../../../../../src/main/phrase';
import { currentWorkspace } from '../../../../../src/main/workspaces/current';
import { setWorkspaceRoute } from '../../../../../src/main/workspaces/route';
import { workspaceScope } from '../../../../../src/main/workspaces/scope';
import { flush, sessions, Contents, type View, type Window } from '../../browser/pane';

const contents = (tab: BrowserTab): Contents => tab.view.webContents as unknown as Contents;
const all = (): BrowserTab[] => [...paneTabs.values()];
const urls = (): string[] => tabs().tabs.map(({ url }) => url);

function open(url: string, { chat = 'chat', owner, route }: { chat?: string; owner?: string; route?: BrowserRoute } = {}): BrowserTab {
	const tab = createTab(chat, owner, route);
	contents(tab).navigate(url);
	return tab;
}

function ask(tab: BrowserTab, url: string, disposition = 'foreground-tab') {
	return contents(tab).opened!({ url, disposition, referrer: { url: 'https://a.example/', policy: 'default' } });
}

const click = (tab: BrowserTab): boolean => contents(tab).emit('input-event', {}, { type: 'mouseDown' });

beforeAll(() => jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] }));
beforeEach(() => {
	for (const tab of all()) closeTab(tab);
	acting.clear();
	acted.clear();
	closedTabs.length = 0;
	history([], true);
	mockLocked.mockReturnValue(false);
});
afterAll(() => {
	jest.useRealTimers();
	fs.rmSync(root, { recursive: true, force: true });
});

describe('a new tab', () => {
	it('is shut in: no page gets Node, and every one runs in the sandbox', () => {
		const tab = open('https://a.example/');
		expect((tab.view as unknown as View).options.webPreferences).toEqual({
			partition: 'persist:agent-browser',
			sandbox: true,
			contextIsolation: true,
			nodeIntegration: false,
			focusOnNavigation: false,
		});
	});

	it('takes the connection of its workspace, and a chat that leaves no trace a private one', () => {
		expect(open('https://a.example/').route).toBe('direct');
		setWorkspaceRoute(currentWorkspace().id, 'tor');
		expect(open('https://a.example/').route).toBe('tor');
		setWorkspaceRoute(currentWorkspace().id, 'direct');
		pendingAnonymous.add('quiet');
		expect(open('https://a.example/', { chat: 'quiet' }).route).toBe('private');
		pendingAnonymous.delete('quiet');
	});

	it('that is not direct has a profile of its own, wiped with its last tab', async () => {
		const one = open('https://a.example/', { route: 'private' });
		const two = open('https://a.example/', { route: 'private' });
		expect(one.partition).not.toBe(two.partition);
		expect([one.partition, two.partition].some((name) => name.startsWith('persist:'))).toBe(false);
		await command({ command: 'duplicate', targetId: one.id });
		const copy = all().at(-1)!;
		expect(copy.partition).toBe(one.partition);
		const { clearData } = sessions.get(one.partition)!;
		closeTab(one);
		expect(clearData).not.toHaveBeenCalled();
		closeTab(copy);
		expect(clearData).toHaveBeenCalledTimes(1);
	});

	it('never wipes the profile with the sign-ins of the user', () => {
		const tab = open('https://a.example/');
		const { clearData } = sessions.get(tab.partition)!;
		clearData.mockClear();
		closeTab(tab);
		expect(clearData).not.toHaveBeenCalled();
	});
});

describe('history', () => {
	it('keeps the pages the user opened, with their titles', () => {
		const tab = createTab('chat');
		contents(tab).titles['https://a.example/'] = 'A';
		contents(tab).navigate('https://a.example/');
		contents(tab).emit('did-navigate-in-page', {}, 'https://a.example/#two', true);
		contents(tab).emit('did-navigate-in-page', {}, 'https://ads.example/', false);
		expect(Object.fromEntries(history().map(({ url, title }) => [url, title]))).toEqual({
			'https://a.example/': 'A',
			'https://a.example/#two': '',
		});
	});

	it.each([
		['a private tab', () => open('https://a.example/', { route: 'private' })],
		['a Tor tab', () => open('https://a.example/', { route: 'tor' })],
		['a page the assistant opens', () => (acting.set('chat', 1), open('https://a.example/', { owner: 'run' }))],
		['a tab that was just closed', () => {
			const tab = createTab('chat');
			closeTab(tab);
			contents(tab).emit('did-navigate', {}, 'https://a.example/', 200);
		}],
		['a chat that leaves no trace', () => (pendingAnonymous.add('quiet'), open('https://a.example/', { chat: 'quiet', route: 'direct' }))],
	])('does not keep the pages of %s', (_name, visit) => {
		visit();
		pendingAnonymous.delete('quiet');
		expect(history()).toEqual([]);
	});
});

describe('history of a tab the assistant worked in', () => {
	const load = (tab: BrowserTab, url: string, initiator?: BrowserTab): void =>
		void contents(tab).emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url, ...(initiator ? { initiator: { contents: contents(initiator) } } : {}) });
	const arrive = (tab: BrowserTab, url: string): void => void contents(tab).emit('did-navigate', {}, url, 200);
	const kept = (): string[] => history().map(({ url }) => url);

	it('keeps out a page its click leads to, also one that comes after it is done', () => {
		const tab = open('https://a.example/');
		acting.set('chat', 1);
		load(tab, 'https://a.example/slow', tab);
		acting.delete('chat');
		arrive(tab, 'https://a.example/slow');
		expect(kept()).toEqual(['https://a.example/']);
	});

	it('goes on with the page the user opens next, by a click or an address', () => {
		const tab = open('https://a.example/', { owner: 'run' });
		acting.set('chat', 1);
		load(tab, 'https://a.example/form', tab);
		arrive(tab, 'https://a.example/form');
		acting.delete('chat');
		history([], true);
		click(tab);
		load(tab, 'https://a.example/clicked', tab);
		arrive(tab, 'https://a.example/clicked');
		jest.setSystemTime(Date.now() + 60_000);
		load(tab, 'https://a.example/typed');
		arrive(tab, 'https://a.example/typed');
		expect(kept().sort()).toEqual(['https://a.example/clicked', 'https://a.example/typed']);
	});
});

describe('a page that opens a window', () => {
	it('gets a tab beside it, in the same chat and profile', () => {
		const tab = open('https://a.example/');
		const last = open('https://z.example/');
		click(tab);
		const answer = ask(tab, 'https://a.example/next');
		expect(answer.action).toBe('allow');
		const guest = new Contents(contents(tab).session);
		expect(answer.createWindow!({ webContents: guest })).toBe(guest);
		const opened = all().at(-1)!;
		expect(opened).toMatchObject({ chat: 'chat', partition: tab.partition, source: tab.id, guest: true });
		expect(tabs().tabs.map(({ targetId }) => targetId)).toEqual([tab.id, opened.id, last.id]);
	});

	it('opens in the background without a window of its own', async () => {
		const tab = open('https://a.example/');
		expect(ask(tab, 'https://b.example/', 'background-tab')).toEqual({ action: 'deny' });
		await flush();
		expect(urls()).toEqual(['https://a.example/', 'https://b.example/']);
		expect(all().at(-1)!.order).toBeLessThan(tab.order);
	});

	it.each(['file:///etc/passwd', 'javascript:alert(1)', 'chrome://settings', 'smb://server/share', 'kucedr://auth'])(
		'cannot open %s',
		(url) => {
			const tab = open('https://a.example/');
			click(tab);
			expect(ask(tab, url)).toEqual({ action: 'deny' });
			expect(all()).toHaveLength(1);
			expect(mockExternal).not.toHaveBeenCalled();
		}
	);

	it('hands a mail address to the mail program only after a click', () => {
		const tab = open('https://a.example/');
		ask(tab, 'mailto:sam@a.example');
		expect(mockExternal).not.toHaveBeenCalled();
		click(tab);
		ask(tab, 'mailto:sam@a.example');
		ask(tab, 'mailto:jo@a.example');
		expect(mockExternal.mock.calls).toEqual([['mailto:sam@a.example']]);
	});

	it('is stopped once fifty tabs are open, unless the user clicked', () => {
		const tab = open('https://a.example/');
		while (all().length < 50) createTab('chat');
		expect(ask(tab, 'https://b.example/')).toEqual({ action: 'deny' });
		expect(ask(tab, 'https://c.example/')).toEqual({ action: 'deny' });
		expect(tab.blocked).toEqual([{ url: 'https://b.example/', reason: 'popup' }]);
		click(tab);
		expect(ask(tab, 'https://b.example/').action).toBe('allow');
		expect(ask(tab, 'https://b.example/').action).toBe('deny');
	});

	describe('for a sign-in', () => {
		const separate = (tab: BrowserTab, url: string): boolean => {
			const answer = ask(tab, url, 'new-window');
			return answer.action === 'allow' && answer.outlivesOpener === false;
		};

		it('gets a real window only after a click, on its own site or a known provider', () => {
			const tab = open('https://a.example/');
			expect(separate(tab, 'https://accounts.google.com/o/oauth2')).toBe(false);
			click(tab);
			expect(separate(tab, 'https://accounts.google.com/o/oauth2')).toBe(true);
			expect(separate(tab, 'https://login.a.example/')).toBe(true);
			expect(separate(tab, 'https://evil.example/')).toBe(false);
			expect(separate(tab, 'http://login.a.example/')).toBe(false);
			jest.advanceTimersByTime(5_001);
			expect(separate(tab, 'https://accounts.google.com/o/oauth2')).toBe(false);
		});

		it('gets none in a tab the assistant opened or works in', () => {
			const tab = open('https://a.example/', { owner: 'run' });
			click(tab);
			expect(separate(tab, 'https://accounts.google.com/')).toBe(false);
			const mine = open('https://a.example/');
			click(mine);
			acting.set('chat', 1);
			expect(separate(mine, 'https://accounts.google.com/')).toBe(false);
		});

		it('keeps that window shut in, one at a time, and closes it with the tab', () => {
			const tab = open('https://a.example/');
			click(tab);
			const guest = new Contents(contents(tab).session);
			ask(tab, 'https://accounts.google.com/', 'new-window').createWindow!({ webContents: guest });
			const popup = tab.popup as unknown as Window;
			expect(popup.options).toMatchObject({ webPreferences: { partition: tab.partition, sandbox: true, contextIsolation: true, nodeIntegration: false } });
			expect(guest.opened!({ url: 'https://b.example/' })).toEqual({ action: 'deny' });
			const leave = { preventDefault: jest.fn() };
			guest.emit('will-navigate', leave, 'file:///etc/passwd');
			expect(leave.preventDefault).toHaveBeenCalledTimes(1);
			guest.emit('will-navigate', leave, 'https://b.example/');
			expect(leave.preventDefault).toHaveBeenCalledTimes(1);
			click(tab);
			expect(separate(tab, 'https://accounts.google.com/')).toBe(false);
			closeTab(tab);
			expect(popup.destroyed).toBe(true);
		});
	});

	it('cannot leave the web in its own tab', () => {
		const tab = open('https://a.example/');
		const leave = { preventDefault: jest.fn() };
		for (const url of ['file:///etc/passwd', 'chrome://settings', 'vscode://open']) contents(tab).emit('will-navigate', leave, url);
		expect(leave.preventDefault).toHaveBeenCalledTimes(3);
		contents(tab).emit('will-navigate', leave, 'https://b.example/');
		expect(leave.preventDefault).toHaveBeenCalledTimes(3);
	});
});

describe('a site that asks for a name and password', () => {
	const request = (tab: BrowserTab, details: object, auth: object = {}) => {
		const event = { preventDefault: jest.fn() };
		const answer = jest.fn();
		contents(tab).emit('login', event, { url: 'https://a.example/x', isMainFrame: true, ...details }, { isProxy: false, ...auth }, answer);
		return { held: event.preventDefault.mock.calls.length > 0, answer };
	};

	it('asks the user in the pane, and gives nothing when the assistant acts', async () => {
		const tab = open('https://a.example/');
		const first = request(tab, {});
		expect(first.held).toBe(true);
		expect(tabs().tabs[0].login).toEqual({ id: expect.any(Number), site: 'https://a.example' });
		const second = request(tab, {});
		expect(first.answer).toHaveBeenCalledWith();
		expect(second.answer).not.toHaveBeenCalled();
		acting.set('chat', 1);
		expect(request(tab, {}).held).toBe(false);
	});

	it('does not ask for a part of the page or for the proxy', () => {
		const tab = open('https://a.example/');
		expect(request(tab, { isMainFrame: false }).held).toBe(false);
		expect(request(tab, {}, { isProxy: true }).held).toBe(false);
		expect(tab.login).toBeUndefined();
	});
});

describe('commands of the pane', () => {
	it('open an address or a search, and refuse a bad one without leaving a tab', async () => {
		await command({ command: 'new', chat: 'chat', url: 'b.example' });
		await flush();
		expect(urls()).toEqual(['https://b.example']);
		await expect(command({ command: 'new', chat: 'chat', url: 'https://' })).rejects.toThrow(phrase('enterAddress'));
		expect(all()).toHaveLength(1);
		await expect(command({ command: 'reload', targetId: 't0' })).rejects.toThrow(phrase('tabClosed'));
	});

	it('do nothing while the app is locked', async () => {
		mockLocked.mockReturnValue(true);
		await command({ command: 'new', chat: 'chat', url: 'b.example' });
		expect(all()).toEqual([]);
	});

	it('do not reach the tabs of another workspace', async () => {
		const tab = open('https://a.example/');
		await workspaceScope.run({ ...currentWorkspace(), id: 'other' }, async () => {
			expect(tabs().tabs).toEqual([]);
			await expect(command({ command: 'close', targetId: tab.id })).rejects.toThrow(phrase('tabClosed'));
		});
		expect(paneTabs.has(tab.id)).toBe(true);
	});

	it('bring a closed tab back where it was, with its pages', async () => {
		const first = open('https://a.example/');
		const second = open('https://b.example/one');
		contents(second).navigate('https://b.example/two');
		open('https://c.example/');
		await command({ command: 'close', targetId: second.id });
		expect(tabs().reopen).toBe(true);
		await command({ command: 'reopen' });
		expect(urls()).toEqual(['https://a.example/', 'https://b.example/two', 'https://c.example/']);
		expect(tabs().reopen).toBe(false);
		const back = tabs().tabs[1].targetId;
		await wake(paneTabs.get(back)!);
		expect(contents(paneTabs.get(back)!).navigationHistory.canGoBack()).toBe(true);
		await command({ command: 'pin', targetId: back });
		expect(urls()[0]).toBe('https://b.example/two');
		await command({ command: 'move', targetId: first.id, index: 2 });
		expect(urls()).toEqual(['https://b.example/two', 'https://c.example/', 'https://a.example/']);
	});

	it('go back and forward, zoom, find and mute in the tab they name', async () => {
		const tab = open('https://a.example/one');
		contents(tab).navigate('https://a.example/two');
		const other = open('https://b.example/');
		const run = (name: string, more: object = {}) => command({ command: name, targetId: tab.id, ...more } as never);
		await run('back');
		expect(tabs().tabs[0]).toMatchObject({ url: 'https://a.example/one', back: false, forward: true });
		await run('forward');
		await run('zoomIn');
		await run('zoomIn');
		await run('mute');
		expect(tabs().tabs[0]).toMatchObject({ url: 'https://a.example/two', zoom: 1.25, muted: true });
		await run('zoomOut');
		await run('zoomOut');
		await run('zoomOut');
		expect(contents(tab).zoom).toBe(0.9);
		await run('zoomReset');
		await run('find', { text: 'word' });
		contents(tab).emit('found-in-page', {}, { activeMatchOrdinal: 1, matches: 3 });
		expect(tabs().tabs[0].found).toEqual({ active: 1, matches: 3 });
		await run('find', { text: 'word', back: true });
		expect(contents(tab).findInPage.mock.calls).toEqual([
			['word', { forward: true, findNext: true }],
			['word', { forward: false, findNext: false }],
		]);
		await run('find');
		expect(tabs().tabs[0]).not.toHaveProperty('found');
		expect(tabs().tabs[1]).toMatchObject({ targetId: other.id, url: 'https://b.example/' });
		expect(tabs().tabs[1]).not.toHaveProperty('muted');
	});

	it('save a page under a name that stays in Downloads, and a picture as it is', async () => {
		const tab = createTab('chat');
		contents(tab).titles['https://a.example/'] = '../..\\a:b*c?"<d>|';
		contents(tab).navigate('https://a.example/');
		const ask = jest.fn(async (_options: { defaultPath: string }) => ({ filePath: '/chosen.mhtml' }));
		Object.assign(dialog, { showSaveDialog: ask });
		await command({ command: 'save', targetId: tab.id });
		expect(path.dirname(ask.mock.calls[0][0].defaultPath)).toBe(process.cwd());
		expect(path.basename(ask.mock.calls[0][0].defaultPath)).toBe('a b c d.mhtml');
		expect(contents(tab).savePage).toHaveBeenCalledWith('/chosen.mhtml', 'MHTML');
		contents(tab).mainFrame.executeJavaScript.mockResolvedValue('image/png');
		await command({ command: 'save', targetId: tab.id });
		expect(contents(tab).downloadURL).toHaveBeenCalledWith('https://a.example/');
		expect(ask).toHaveBeenCalledTimes(1);
	});

	it('do not remember a closed private tab, or one whose page left the history', async () => {
		await command({ command: 'close', targetId: open('https://a.example/', { route: 'private' }).id });
		expect(tabs().reopen).toBe(false);
		await command({ command: 'close', targetId: open('https://a.example/').id });
		await command({ command: 'close', targetId: open('https://b.example/').id });
		forget('https://b.example/');
		expect(closedTabs.map(({ pages }) => pages.entries[0].url)).toEqual(['https://a.example/']);
		forget();
		expect(tabs().reopen).toBe(false);
	});

	it('hand a refused sign-in to the browser of the system from the page before it', async () => {
		const tab = open('https://shop.example/account');
		contents(tab).navigate('https://accounts.google.com/v3/signin?client_id=1');
		expect(tabs().tabs[0].handoff).toBe('signin');
		await command({ command: 'handoff', targetId: tab.id });
		expect(mockExternal.mock.calls).toEqual([['https://shop.example/account']]);
		const quiet = open('https://a.example/', { route: 'private' });
		await expect(command({ command: 'handoff', targetId: quiet.id })).rejects.toThrow(phrase('directTabsOnly'));
	});
});

describe('a page that goes wrong', () => {
	it('says why, until the next page', () => {
		const tab = open('https://a.example/');
		contents(tab).emit('did-fail-load', {}, -3, 'ERR_ABORTED', 'https://b.example/', true);
		contents(tab).emit('did-fail-load', {}, -105, 'ERR_NAME_NOT_RESOLVED', 'https://ads.example/', false);
		expect(tabs().tabs[0]).not.toHaveProperty('error');
		contents(tab).emit('did-fail-load', {}, -105, 'ERR_NAME_NOT_RESOLVED', 'https://b.example/', true);
		expect(tabs().tabs[0].error).toBe('ERR_NAME_NOT_RESOLVED');
		contents(tab).navigate('https://a.example/');
		expect(tabs().tabs[0]).not.toHaveProperty('error');
		contents(tab).emit('render-process-gone', {}, { reason: 'oom' });
		expect(tabs().tabs[0].error).toBe(words().crashed);
	});

	it('that refuses this browser is offered to the other one, until the user says no', async () => {
		const tab = createTab('chat');
		contents(tab).page = () => ({ code: 403 });
		contents(tab).navigate('https://strict.example/');
		expect(tabs().tabs[0].handoff).toBe('refused');
		await command({ command: 'dismiss', targetId: tab.id });
		expect(tabs().tabs[0]).not.toHaveProperty('handoff');
		contents(tab).navigate('https://strict.example/again');
		expect(tabs().tabs[0]).not.toHaveProperty('handoff');
	});

	it('cannot keep the user from leaving it', () => {
		const tab = open('https://a.example/');
		const leave = { preventDefault: jest.fn() };
		contents(tab).emit('will-prevent-unload', leave);
		expect(leave.preventDefault).toHaveBeenCalled();
	});
});

describe('tabs over a restart', () => {
	const file = (): string => path.join(currentWorkspace().browser, 'tabs.json');

	it('come back unloaded, and load when shown', async () => {
		const tab = open('https://a.example/one');
		contents(tab).navigate('https://a.example/two');
		tab.scroll = { url: 'https://a.example/two', y: 300 };
		open('https://secret.example/', { route: 'private' });
		open('https://hidden.example/', { route: 'tor' });
		saveTabs();
		jest.advanceTimersByTime(1_000);
		for (const item of all()) closeTab(item);
		setReopenTabs(false);
		restoreTabs();
		expect(all()).toEqual([]);
		setReopenTabs(true);
		restoreTabs();
		expect(urls()).toEqual(['https://a.example/two']);
		const [back] = all();
		expect(contents(back).loadURL).not.toHaveBeenCalled();
		await wake(back);
		expect(contents(back).getURL()).toBe('https://a.example/two');
		contents(back).emit('did-finish-load');
		expect(contents(back).executeJavaScript).toHaveBeenCalledWith('scrollTo(0, 300)');
		await wake(back);
		expect(contents(back).navigationHistory.restore).toHaveBeenCalledTimes(1);
	});

	it('are not kept from a chat that leaves no trace', () => {
		pendingAnonymous.add('quiet');
		open('https://hush.example/', { chat: 'quiet', route: 'direct' });
		open('https://a.example/');
		saveTabs();
		jest.advanceTimersByTime(1_000);
		pendingAnonymous.delete('quiet');
		expect(fs.readFileSync(file(), 'utf8')).toContain('a.example');
		expect(fs.readFileSync(file(), 'utf8')).not.toContain('hush.example');
	});

	it('start empty when the file is damaged, which is set aside', () => {
		setReopenTabs(true);
		fs.writeFileSync(file(), '{"tabs":');
		restoreTabs();
		expect(all()).toEqual([]);
		expect(fs.existsSync(file())).toBe(false);
		expect(fs.readdirSync(path.dirname(file())).some((name) => name.startsWith('tabs.json.damaged'))).toBe(true);
	});
});

it('writes the tabs once more when the app quits, and closing them after that changes nothing', () => {
	open('https://last.example/');
	const file = path.join(currentWorkspace().browser, 'tabs.json');
	saveTabs(true);
	expect(fs.readFileSync(file, 'utf8')).toContain('last.example');
	for (const tab of all()) closeTab(tab);
	saveTabs();
	jest.advanceTimersByTime(5_000);
	expect(fs.readFileSync(file, 'utf8')).toContain('last.example');
});

describe('a tab nobody looks at', () => {
	const seen = (tab: BrowserTab): boolean => {
		const calls = contents(tab).commands.filter(([method]) => method === 'Emulation.setFocusEmulationEnabled');
		return (calls.at(-1)![1] as { enabled: boolean }).enabled;
	};

	it('rests after a minute and wakes when used', async () => {
		const tab = open('https://a.example/');
		jest.advanceTimersByTime(59_000);
		restTabs();
		expect([tab.resting, seen(tab)]).toEqual([false, true]);
		jest.advanceTimersByTime(1_000);
		restTabs();
		expect([tab.resting, seen(tab)]).toEqual([true, false]);
		await wake(tab);
		expect([tab.resting, seen(tab)]).toEqual([false, true]);
	});

	it('does not rest while the assistant works in its chat', () => {
		const tab = open('https://a.example/');
		acting.set('chat', 1);
		jest.advanceTimersByTime(120_000);
		restTabs();
		expect(tab.resting).toBe(false);
	});
});
