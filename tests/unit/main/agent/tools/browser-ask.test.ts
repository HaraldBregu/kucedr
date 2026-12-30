import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-ask-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;

jest.mock('electron', () => jest.requireActual<typeof import('../../browser/pane')>('../../browser/pane').electron);
jest.mock('../../../../../src/main/browser/tor', () => ({ findTor: async () => '127.0.0.1:9050' }));

import { systemPreferences } from 'electron';
import type { BrowserRoute } from '../../../../../src/shared/browser';
import { answerPermission } from '../../../../../src/main/agent/tools/web/browser/answer';
import { closeTab } from '../../../../../src/main/agent/tools/web/browser/close';
import { createTab } from '../../../../../src/main/agent/tools/web/browser/create';
import { acting, paneTabs, type BrowserTab } from '../../../../../src/main/agent/tools/web/browser/pane';
import { tabs } from '../../../../../src/main/agent/tools/web/browser/tabs';
import { flush, sessions, type Contents } from '../../browser/pane';

const platform = process.platform;
const at = (name: NodeJS.Platform): void => void Object.defineProperty(process, 'platform', { value: name });
const contents = (tab: BrowserTab): Contents => tab.view.webContents as unknown as Contents;

function open(route: BrowserRoute = 'direct', owner?: string): BrowserTab {
	const tab = createTab('chat', owner, route);
	contents(tab).navigate('https://meet.example/room');
	return tab;
}

function ask(tab: BrowserTab, permission = 'media', details: object = {}) {
	const answer = jest.fn();
	const handler = sessions.get(tab.partition)!.handlers.permission as unknown as (...args: unknown[]) => void;
	handler(tab.view.webContents, permission, answer, {
		mediaTypes: ['video'],
		isMainFrame: true,
		requestingUrl: 'https://meet.example/room',
		...details,
	});
	return answer;
}

beforeAll(() => jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] }));
beforeEach(() => {
	at('linux');
	acting.clear();
	for (const tab of paneTabs.values()) closeTab(tab);
});
afterEach(() => at(platform));
afterAll(() => {
	jest.useRealTimers();
	fs.rmSync(root, { recursive: true, force: true });
});

describe('a page that wants the camera or the microphone', () => {
	it('waits for the user, and the answer holds for that page only', async () => {
		const tab = open();
		const first = ask(tab, 'media', { mediaTypes: ['video', 'audio'] });
		expect(first).not.toHaveBeenCalled();
		expect(tabs().tabs[0].permission).toEqual({ site: 'meet.example', kinds: ['camera', 'microphone'] });
		await answerPermission(tab, 'allow');
		expect(first).toHaveBeenCalledWith(true);
		expect(ask(tab)).toHaveBeenCalledWith(true);
		contents(tab).navigate('https://meet.example/other');
		expect(ask(tab)).not.toHaveBeenCalled();
	});

	it.each(['block', 'dismiss'] as const)('is refused with %s, and asks again', async (answer) => {
		const tab = open();
		const first = ask(tab);
		await answerPermission(tab, answer);
		expect(first).toHaveBeenCalledWith(false);
		expect(tab.permission).toBeUndefined();
		expect(ask(tab)).not.toHaveBeenCalled();
	});

	it('gives one kind without giving the other', async () => {
		const tab = open();
		ask(tab, 'media', { mediaTypes: ['audio'] });
		await answerPermission(tab, 'allow');
		expect(ask(tab, 'media', { mediaTypes: ['audio'] })).toHaveBeenCalledWith(true);
		expect(ask(tab, 'media', { mediaTypes: ['video', 'audio'] })).not.toHaveBeenCalled();
	});

	it('gets one question for requests that come together', async () => {
		const tab = open();
		const first = ask(tab, 'media', { mediaTypes: ['audio'] });
		const second = ask(tab);
		expect(tab.permission?.kinds).toEqual(['microphone', 'camera']);
		await answerPermission(tab, 'allow');
		expect([first.mock.calls, second.mock.calls]).toEqual([[[true]], [[true]]]);
	});

	it('gets nothing when the tab went to another site before the answer', async () => {
		const tab = open();
		const answer = ask(tab);
		contents(tab).entries[0].url = 'https://other.example/';
		await answerPermission(tab, 'allow');
		expect(answer).toHaveBeenCalledWith(false);
		expect(tab.granted).toBeUndefined();
	});

	it('is refused at once when the page changes or the tab closes', async () => {
		const tab = open();
		const first = ask(tab);
		contents(tab).navigate('https://other.example/');
		await flush();
		expect(first).toHaveBeenCalledWith(false);
		const second = ask(tab, 'media', { requestingUrl: 'https://other.example/' });
		closeTab(tab);
		await flush();
		expect(second).toHaveBeenCalledWith(false);
	});

	it.each([
		['the assistant works in the chat of the tab', () => (acting.set('chat', 1), open())],
		['the assistant opened the tab', () => open('direct', 'run')],
		['the tab is a Tor tab', () => open('tor')],
	])('is refused without a question when %s', (_name, tab) => {
		const opened = tab();
		expect(ask(opened)).toHaveBeenCalledWith(false);
		expect(opened.permission).toBeUndefined();
	});

	it.each([
		['in a frame', 'media', { isMainFrame: false }],
		['on a page that is no web page', 'media', { requestingUrl: 'file:///a.html' }],
	])('is refused without a question %s', (_name, permission, details) => {
		const tab = open();
		expect(ask(tab, permission, details)).toHaveBeenCalledWith(false);
		expect(tab.permission).toBeUndefined();
	});

	it('is refused when the assistant starts to work before the answer', async () => {
		const tab = open();
		const answer = ask(tab);
		acting.set('chat', 1);
		await answerPermission(tab, 'allow');
		expect(answer).toHaveBeenCalledWith(false);
	});

	it('is told when the system stands in the way', async () => {
		at('darwin');
		jest.mocked(systemPreferences.askForMediaAccess).mockResolvedValueOnce(false);
		const tab = open();
		const answer = ask(tab);
		await answerPermission(tab, 'allow');
		expect(answer).toHaveBeenCalledWith(false);
		expect(tabs().tabs[0].permission).toEqual({ site: 'meet.example', kinds: ['camera'], blocked: true });
		await answerPermission(tab, 'dismiss');
		at('win32');
		jest.mocked(systemPreferences.getMediaAccessStatus).mockReturnValueOnce('denied');
		const next = ask(tab);
		await answerPermission(tab, 'allow');
		expect(next).toHaveBeenCalledWith(false);
	});
});

it.each(['geolocation', 'notifications', 'midi', 'hid', 'usb', 'serial', 'clipboard-read', 'openExternal', 'display-capture', 'fileSystem'])(
	'refuses %s without a question',
	(permission) => {
		const tab = open();
		tab.touched = Date.now();
		expect(ask(tab, permission)).toHaveBeenCalledWith(false);
		expect(tab.permission).toBeUndefined();
	}
);

it('lets a page hold the pointer or copy only after a click, and never in a Tor tab', () => {
	const tab = open();
	for (const permission of ['pointerLock', 'clipboard-sanitized-write']) {
		tab.touched = undefined;
		expect(ask(tab, permission)).toHaveBeenCalledWith(false);
		contents(tab).emit('input-event', {}, { type: 'mouseDown' });
		expect(ask(tab, permission)).toHaveBeenCalledWith(true);
		jest.advanceTimersByTime(5_001);
		expect(ask(tab, permission)).toHaveBeenCalledWith(false);
	}
	const hidden = open('tor');
	hidden.touched = Date.now();
	for (const permission of ['fullscreen', 'pointerLock', 'clipboard-sanitized-write']) expect(ask(hidden, permission)).toHaveBeenCalledWith(false);
	const check = sessions.get(tab.partition)!.handlers.check as unknown as () => boolean;
	expect(check()).toBe(false);
});
