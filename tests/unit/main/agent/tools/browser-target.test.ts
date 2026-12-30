import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-target-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;

const mockPrivacy = jest.fn(() => false);
jest.mock('../../../../../src/main/privacy/state', () => ({
	...jest.requireActual<object>('../../../../../src/main/privacy/state'),
	isPrivacyEnabled: () => mockPrivacy(),
}));

import { target } from '../../../../../src/main/agent/tools/web/browser/target';
import { words } from '../../../../../src/main/agent/tools/web/browser/words';
import { library } from '../../../../../src/main/browser/library';
import { phrase } from '../../../../../src/main/phrase';

const ONION = 'duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion';

beforeEach(() => library({ bookmarks: [], search: 'https://find.example/?q=%s' }));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe('what the address bar opens', () => {
	it.each([
		['kucedr.example', 'https://kucedr.example'],
		['  kucedr.example/a?b=c#d  ', 'https://kucedr.example/a?b=c#d'],
		['http://kucedr.example', 'http://kucedr.example'],
		['HTTPS://Kucedr.example/A', 'HTTPS://Kucedr.example/A'],
		['localhost:3000', 'http://localhost:3000'],
		['localhost', 'http://localhost'],
		['127.0.0.1:8080/a', 'http://127.0.0.1:8080/a'],
		['[::1]:5173', 'http://[::1]:5173'],
		['192.168.1.1', 'http://192.168.1.1'],
		['printer.local', 'http://printer.local'],
		['8.8.8.8', 'https://8.8.8.8'],
	])('goes to the page for %s', (typed, url) => {
		expect(target(typed)).toBe(url);
	});

	it.each([
		['weather rome', 'https://find.example/?q=weather%20rome'],
		['what is 2+2?', 'https://find.example/?q=what%20is%202%2B2%3F'],
		['kucedr', 'https://find.example/?q=kucedr'],
		['localhosting', 'https://find.example/?q=localhosting'],
		['node.js tutorial', 'https://find.example/?q=node.js%20tutorial'],
		['a&b=c', 'https://find.example/?q=a%26b%3Dc'],
	])('searches for %s', (typed, url) => {
		expect(target(typed)).toBe(url);
	});

	it.each([
		'javascript:alert(1)',
		'file:///etc/passwd',
		'data:text/html,<script>alert(1)</script>',
		'chrome://settings',
		'kucedr-script://frame/1',
	])('never opens %s as an address', (typed) => {
		expect(new URL(target(typed)).protocol).toBe('https:');
	});

	it.each(['', '   ', 'https://', 'http://a b', 'javascript:alert(document.cookie)'])('refuses "%s"', (typed) => {
		expect(() => target(typed)).toThrow(phrase('enterAddress'));
	});

	it('keeps an onion address out of tabs that would ask the network for its name', () => {
		expect(() => target(ONION)).toThrow(words().onionOutsideTor);
		expect(() => target(`http://${ONION}/`, 'private')).toThrow(words().onionOutsideTor);
		expect(target(ONION, 'tor')).toContain(ONION);
		mockPrivacy.mockReturnValue(true);
		expect(target(ONION)).toContain(ONION);
		mockPrivacy.mockReturnValue(false);
	});
});
