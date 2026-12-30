import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-menu-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;
const mockLocked = jest.fn(() => false);

jest.mock('electron', () => jest.requireActual<typeof import('../../browser/pane')>('../../browser/pane').electron);
jest.mock('../../../../../src/main/lock/state', () => ({ isLocked: () => mockLocked() }));

import { clipboard, Menu, type MenuItemConstructorOptions } from 'electron';
import { closeTab } from '../../../../../src/main/agent/tools/web/browser/close';
import { createTab } from '../../../../../src/main/agent/tools/web/browser/create';
import { acted, acting, paneTabs, type BrowserTab } from '../../../../../src/main/agent/tools/web/browser/pane';
import { library } from '../../../../../src/main/browser/library';
import { loadTranslations } from '../../../../../src/main/i18n';
import { flush, Window, type Contents, type View } from '../../browser/pane';

const m = loadTranslations('en', 'menu') as unknown as Record<string, string>;
const contents = (tab: BrowserTab): Contents => tab.view.webContents as unknown as Contents;
const all = (): BrowserTab[] => [...paneTabs.values()];

function open(route: 'direct' | 'private' = 'direct'): BrowserTab {
	const tab = createTab('chat', undefined, route);
	contents(tab).navigate('https://a.example/');
	return tab;
}

function menu(tab: BrowserTab, params: object = {}): MenuItemConstructorOptions[] {
	let items: MenuItemConstructorOptions[] = [];
	jest.mocked(Menu.buildFromTemplate).mockImplementation((template) => {
		items = template as MenuItemConstructorOptions[];
		return { popup: jest.fn() } as never;
	});
	contents(tab).emit('context-menu', {}, { linkURL: '', srcURL: '', mediaType: 'none', selectionText: '', editFlags: {}, isEditable: false, x: 1, y: 2, ...params });
	return items;
}

const pick = (items: MenuItemConstructorOptions[], label: string): void => (items.find((item) => item.label === label)!.click as () => void)();
const labels = (items: MenuItemConstructorOptions[]): (string | undefined)[] => items.map(({ label }) => label);

beforeAll(() => jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] }));
beforeEach(() => {
	for (const tab of all()) closeTab(tab);
	acting.clear();
	acted.clear();
	mockLocked.mockReturnValue(false);
});
afterAll(() => {
	jest.useRealTimers();
	fs.rmSync(root, { recursive: true, force: true });
});

describe('the menu of a page', () => {
	it('opens a link in a new tab or a private one, copies it or saves it', async () => {
		const tab = open();
		const items = menu(tab, { linkURL: 'https://b.example/file.zip' });
		pick(items, m.openLink);
		pick(items, m.openLinkPrivate);
		await flush();
		expect(all().slice(1).map((opened) => [opened.route, contents(opened).getURL()])).toEqual([
			['direct', 'https://b.example/file.zip'],
			['private', 'https://b.example/file.zip'],
		]);
		expect(all()[2].partition).not.toBe(tab.partition);
		pick(items, m.copyLink);
		expect(clipboard.writeText).toHaveBeenCalledWith('https://b.example/file.zip');
		pick(items, m.downloadLink);
		expect(tab.wanted).toBe('https://b.example/file.zip');
		expect(contents(tab).downloadURL).toHaveBeenCalledWith('https://b.example/file.zip');
	});

	it('opens and saves nothing that is no web address', () => {
		const tab = open();
		expect(labels(menu(tab, { linkURL: 'file:///etc/passwd' }))).toEqual([m.copyLink, undefined, m.inspect]);
		expect(labels(menu(tab, { mediaType: 'image', srcURL: 'data:image/png;base64,AAAA' }))).toEqual([m.copyImage, undefined, m.inspect]);
		expect(labels(menu(tab, { mediaType: 'video', srcURL: 'blob:https://a.example/1' }))).not.toContain(m.downloadMedia);
	});

	it('searches for the marked words with the engine of the user', async () => {
		library({ bookmarks: [], search: 'https://find.example/?q=%s' });
		const tab = open();
		const items = menu(tab, { selectionText: ' $& R&D ' });
		pick(items, items.find(({ label }) => label?.includes('R&&D'))!.label!);
		await flush();
		expect(contents(all().at(-1)!).getURL()).toBe('https://find.example/?q=%24%26%20R%26D');
	});

	it('does nothing while the assistant works, once the tab is gone, or while the app is locked', () => {
		const tab = open();
		acting.set('chat', 1);
		expect(menu(tab, { linkURL: 'https://b.example/' })).toEqual([]);
		acting.clear();
		const items = menu(tab, { linkURL: 'https://b.example/' });
		mockLocked.mockReturnValue(true);
		pick(items, m.openLink);
		pick(items, m.copyLink);
		mockLocked.mockReturnValue(false);
		closeTab(tab);
		pick(items, m.openLink);
		expect(all()).toEqual([]);
		expect(clipboard.writeText).not.toHaveBeenCalled();
	});
});

describe('a page that fills the window', () => {
	function shown(): { tab: BrowserTab; host: Window; view: View } {
		const tab = open();
		const host = new Window();
		tab.host = host as never;
		const view = tab.view as unknown as View;
		view.setBounds({ x: 300, y: 50, width: 700, height: 600 });
		return { tab, host, view };
	}

	it('is named in a notice, so it cannot pass for something else', () => {
		const { tab, host, view } = shown();
		contents(tab).emit('enter-html-full-screen');
		expect(view.getBounds()).toEqual({ x: 0, y: 0, width: 1000, height: 700 });
		const [notice] = [...host.children];
		expect(decodeURIComponent(notice.webContents.getURL())).toContain('https://a.example');
		host.bounds = { x: 0, y: 0, width: 1400, height: 900 };
		host.emit('resize');
		expect(view.getBounds()).toEqual({ x: 0, y: 0, width: 1400, height: 900 });
		jest.advanceTimersByTime(4_000);
		expect(host.children.size).toBe(0);
		contents(tab).emit('leave-html-full-screen');
		expect(view.getBounds()).toEqual({ x: 300, y: 50, width: 700, height: 600 });
		expect(tab.full).toBeUndefined();
	});

	it('is sent back at once when the assistant drives it or just did', () => {
		const { tab, view } = shown();
		acting.set('chat', 1);
		contents(tab).emit('enter-html-full-screen');
		expect(contents(tab).sendInputEvent).toHaveBeenCalledWith({ type: 'keyDown', keyCode: 'Escape' });
		acting.clear();
		acted.set('chat', Date.now());
		contents(tab).emit('enter-html-full-screen');
		expect(contents(tab).sendInputEvent).toHaveBeenCalledTimes(2);
		expect(view.getBounds()).toEqual({ x: 300, y: 50, width: 700, height: 600 });
		contents(tab).emit('input-event', {}, { type: 'mouseDown' });
		contents(tab).emit('enter-html-full-screen');
		expect(tab.full).toBeDefined();
		contents(tab).emit('leave-html-full-screen');
	});
});
