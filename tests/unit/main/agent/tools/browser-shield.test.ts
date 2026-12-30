import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-background-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;
const mockLaunch = jest.fn();

jest.mock('playwright-core', () => ({ chromium: { launchPersistentContext: mockLaunch } }));
jest.mock('node:dns/promises', () => ({
	lookup: async (host: string) => [{ address: host === 'inside.example' ? '10.0.0.5' : '203.0.113.9', family: 4 }],
}));
jest.mock('../../../../../src/main/shield/hosts', () => ({ hosts: () => new Set(['bad.example']) }));
jest.mock('../../../../../src/main/shield/list', () => ({
	list: () => ({ block: new Map([['ads.example', new Set(['script', 'xmlhttprequest'])]]), allow: new Map() }),
}));
jest.mock('../../../../../src/main/shield/secrets', () => ({ storedSecrets: () => ['stored-key-0123456789'] }));

import type { BrowserRoute } from '../../../../../src/shared/browser';
import { createBackgroundBrowser } from '../../../../../src/main/agent/tools/web/browser/background';
import { currentWorkspace } from '../../../../../src/main/workspaces/current';
import { setWorkspaceRoute } from '../../../../../src/main/workspaces/route';

type Handler = (target: object) => Promise<void>;

function chrome() {
	const page = Object.assign(new EventEmitter(), {
		at: 'https://site.example/',
		url: () => page.at,
		title: async () => 'Site',
		goto: jest.fn(async (url: string) => void (page.at = url)),
		opener: async () => null,
		close: jest.fn(async () => void page.emit('close')),
	});
	const handlers: { request?: Handler; socket?: Handler } = {};
	const context = Object.assign(new EventEmitter(), {
		pages: () => [],
		newPage: jest.fn(async () => page),
		setDefaultTimeout: jest.fn(),
		route: jest.fn(async (_glob: string, handler: Handler) => void (handlers.request = handler)),
		routeWebSocket: jest.fn(async (_glob: RegExp, handler: Handler) => void (handlers.socket = handler)),
		close: jest.fn(async () => undefined),
	});
	mockLaunch.mockResolvedValue(context);
	const frame = (parent: object | null = null) => ({ parentFrame: () => parent, page: () => page });
	const request = async (url: string, { type = 'xhr', navigation = false, method = 'GET', body = null as Buffer | null, parent = null as object | null } = {}) => {
		const route = {
			request: () => ({
				url: () => url,
				method: () => method,
				isNavigationRequest: () => navigation,
				resourceType: () => type,
				postDataBuffer: () => body,
				serviceWorker: () => null,
				frame: () => frame(parent),
			}),
			abort: jest.fn(async (_reason: string) => undefined),
			fulfill: jest.fn(async (_answer: object) => undefined),
			continue: jest.fn(async () => undefined),
		};
		await handlers.request!(route);
		if (route.abort.mock.calls.length) return route.abort.mock.calls[0][0];
		return route.fulfill.mock.calls[0]?.[0] ?? (route.continue.mock.calls.length ? 'sent' : 'left hanging');
	};
	const socket = async (url: string) => {
		const target = { url: () => url, connectToServer: jest.fn(), close: jest.fn(async () => undefined) };
		await handlers.socket!(target);
		return target.connectToServer.mock.calls.length ? 'sent' : 'closed';
	};
	const redirected = (url: string) =>
		page.emit('request', {
			url: () => url,
			method: () => 'GET',
			resourceType: () => 'document',
			redirectedFrom: () => ({}),
			isNavigationRequest: () => true,
			frame: () => frame(),
		});
	return { page, request, socket, redirected };
}

const browser = createBackgroundBrowser();
const use = (input: Record<string, unknown>) => browser.tool.run(input);

afterEach(() => setWorkspaceRoute(currentWorkspace().id, 'direct'));
afterAll(async () => {
	await browser.close();
	fs.rmSync(root, { recursive: true, force: true });
});

it.each(['private', 'proxy', 'vpn', 'tor'])('opens no %s page in a background run', async (route) => {
	await expect(use({ action: 'open', url: 'https://a.example/', route })).rejects.toThrow('only available in the browser pane');
	expect(mockLaunch).not.toHaveBeenCalled();
});

it.each<[BrowserRoute, string]>([
	['tor', 'Tor'],
	['proxy', 'proxy'],
	['vpn', 'VPN'],
])('does not go around the %s connection of the workspace on its own', async (route, name) => {
	setWorkspaceRoute(currentWorkspace().id, route);
	for (const action of ['open', 'start'])
		await expect(use({ action, url: 'https://a.example/' })).rejects.toThrow(`This workspace opens pages over its ${name} connection`);
	expect(mockLaunch).not.toHaveBeenCalled();
});

it('never fills a saved login', async () => {
	await expect(use({ action: 'sign_in', url: 'https://a.example/' })).rejects.toThrow('not in background runs');
});

it.each([
	['file:///etc/passwd', 'must be http or https'],
	['http://127.0.0.1:8080/', 'Private URLs are not allowed.'],
	['https://inside.example/', 'Private URLs are not allowed.'],
	['https://bad.example/', 'known malware sites'],
])('opens no page at %s', async (url, message) => {
	await expect(use({ action: 'open', url })).rejects.toThrow(message);
	expect(mockLaunch).not.toHaveBeenCalled();
});

describe('what an open page may ask for', () => {
	let site: ReturnType<typeof chrome>;

	beforeEach(async () => {
		await use({ action: 'stop' }).catch(() => undefined);
		site = chrome();
		await use({ action: 'open', url: 'https://site.example/' });
	});
	afterEach(async () => {
		const context = await mockLaunch.mock.results.at(-1)?.value;
		context?.emit('close');
	});

	it('is the rest of the web', async () => {
		await expect(site.request('https://cdn.example/a.js', { type: 'script' })).resolves.toBe('sent');
		await expect(site.socket('wss://live.example/')).resolves.toBe('sent');
	});

	it.each([
		['a private address', 'http://192.168.1.1/'],
		['a name that leads to a private address', 'https://inside.example/'],
		['a dangerous site', 'https://bad.example/x.js'],
		['a tracker', 'https://ads.example/x.js'],
		['an address that carries a stored key', 'https://b.example/?k=stored-key-0123456789'],
		['something that is no web address', 'nonsense'],
	])('is not %s', async (_name, url) => {
		await expect(site.request(url)).resolves.toBe('blockedbyclient');
	});

	it('is not a body with a stored key, or a socket into the network at home', async () => {
		const body = Buffer.from('{"k":"stored-key-0123456789"}');
		await expect(site.request('https://b.example/', { method: 'POST', body })).resolves.toBe('blockedbyclient');
		await expect(site.request('https://b.example/', { method: 'POST', body: Buffer.from('{}') })).resolves.toBe('sent');
		await expect(site.socket('ws://192.168.1.1/')).resolves.toBe('closed');
		await expect(site.socket('wss://inside.example/')).resolves.toBe('closed');
	});

	it('goes without tracking tags, for a page and not for its parts', async () => {
		await expect(site.request('https://b.example/?a=1&gclid=2', { navigation: true, type: 'document' })).resolves.toEqual({
			status: 307,
			headers: { location: 'https://b.example/?a=1' },
		});
		await expect(site.request('https://b.example/?a=1&gclid=2', { navigation: true, type: 'document', parent: {} })).resolves.toBe('sent');
	});

	it('closes the page when it is sent on to a place it may not go', async () => {
		site.redirected('https://b.example/');
		await new Promise(setImmediate);
		expect(site.page.close).not.toHaveBeenCalled();
		site.redirected('http://169.254.169.254/');
		await new Promise(setImmediate);
		expect(site.page.close).toHaveBeenCalled();
	});

	it('takes no action with a stored key in it', async () => {
		await expect(use({ action: 'act', kind: 'type', ref: 'e1', text: 'stored-key-0123456789' })).rejects.toThrow('Blocked');
		await expect(use({ action: 'act', kind: 'click', ref: '"] , body' })).rejects.toThrow('Invalid ref');
		await expect(use({ action: 'navigate', url: 'http://10.0.0.1/' })).rejects.toThrow('Private URLs are not allowed.');
	});
});
