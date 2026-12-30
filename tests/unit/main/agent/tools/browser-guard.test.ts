import type { Session, WebContents } from 'electron';

jest.mock('../../../../../src/main/shield/hosts', () => ({ hosts: () => new Set(['bad.example']) }));
jest.mock('../../../../../src/main/shield/list', () => ({
	list: () => ({ block: new Map([['ads.example', new Set(['script'])]]), allow: new Map() }),
}));
jest.mock('../../../../../src/main/shield/secrets', () => ({ storedSecrets: () => ['stored-key-0123456789'] }));

import { guard } from '../../../../../src/main/agent/tools/web/browser/guard';
import { acting, paneTabs, type BrowserTab } from '../../../../../src/main/agent/tools/web/browser/pane';
import { pass } from '../../../../../src/main/agent/tools/web/browser/pass';

type Listener = (details: object, callback: (answer: Record<string, unknown>) => void) => void;

const loadURL = jest.fn(async () => undefined);
let shown = 'https://site.example/page';
const contents = { getURL: () => shown, loadURL } as unknown as WebContents;
let tab: BrowserTab;
let addresses: string[] | Error;

function shield(routed = false, open: () => boolean = () => true) {
	const listeners: Record<string, Listener> = {};
	const resolveHost = jest.fn(async () => {
		if (addresses instanceof Error) throw addresses;
		return { endpoints: addresses.map((address) => ({ address })) };
	});
	guard(
		{
			resolveHost,
			webRequest: {
				onBeforeRequest: (listener: Listener) => (listeners.request = listener),
				onBeforeSendHeaders: (listener: Listener) => (listeners.send = listener),
				onHeadersReceived: (listener: Listener) => (listeners.receive = listener),
			},
		} as unknown as Session,
		routed,
		open
	);
	const ask = (name: string, details: object) =>
		new Promise<Record<string, unknown>>((resolve) =>
			listeners[name]({ method: 'GET', resourceType: 'mainFrame', webContents: contents, ...details }, resolve)
		);
	return { ask, resolveHost };
}

beforeEach(() => {
	shown = 'https://site.example/page';
	addresses = ['203.0.113.9'];
	acting.clear();
	paneTabs.clear();
	tab = { id: 't1', chat: 'chat', view: { webContents: contents }, blocked: [], trackers: 0 } as unknown as BrowserTab;
	paneTabs.set(tab.id, tab);
});

it('lets an ordinary page through and takes the tracking tags off its address', async () => {
	const { ask } = shield();
	await expect(ask('request', { url: 'https://site.example/' })).resolves.toEqual({ cancel: false });
	await expect(ask('request', { url: 'https://site.example/?a=1&gclid=2' })).resolves.toEqual({ redirectURL: 'https://site.example/?a=1' });
	await expect(ask('request', { url: 'https://site.example/?gclid=2', method: 'POST' })).resolves.toEqual({ cancel: false });
	await expect(ask('request', { url: 'https://site.example/a.png?gclid=2', resourceType: 'image' })).resolves.toEqual({ cancel: false });
	expect(tab.blocked).toEqual([]);
});

it('sends nothing before the connection of the tab is in place', async () => {
	let open = false;
	const { ask } = shield(true, () => open);
	await expect(ask('request', { url: 'https://site.example/' })).resolves.toEqual({ cancel: true });
	expect(tab.blocked).toEqual([{ url: 'https://site.example/', reason: 'route' }]);
	open = true;
	await expect(ask('request', { url: 'https://site.example/' })).resolves.toEqual({ cancel: false });
});

it('cancels a request it could not check', async () => {
	const { ask } = shield(false, () => {
		throw new Error('no state');
	});
	await expect(ask('request', { url: 'https://site.example/' })).resolves.toEqual({ cancel: true });
	expect(tab.blocked[0].reason).toBe('route');
	const gone = shield();
	gone.resolveHost.mockImplementationOnce(() => {
		throw new Error('The session is gone.');
	});
	await expect(gone.ask('request', { url: 'https://site.example/' })).resolves.toEqual({ cancel: true });
});

it('looks up a name on this computer only outside Tor, proxy and VPN tabs', async () => {
	const routed = shield(true);
	await routed.ask('request', { url: 'https://site.example/' });
	expect(routed.resolveHost).not.toHaveBeenCalled();
	addresses = ['192.168.1.1'];
	const direct = shield();
	await expect(
		direct.ask('request', { url: 'https://inside.example/api', resourceType: 'xhr', initiatorOrigin: 'https://site.example' })
	).resolves.toEqual({ cancel: true });
	expect(tab.blocked).toEqual([{ url: 'https://inside.example/api', reason: 'local' }]);
});

it('keeps a public name that turned private closed to a public page, however often it tries', async () => {
	const { ask } = shield();
	const page = { url: 'https://rebind.example/', initiatorOrigin: 'https://site.example' };
	await expect(ask('request', page)).resolves.toEqual({ cancel: false });
	addresses = ['192.168.1.1'];
	await expect(ask('request', page)).resolves.toEqual({ cancel: true });
	await expect(ask('request', page)).resolves.toEqual({ cancel: true });
});

it('counts every tracker and names each site once, without the address it was called with', async () => {
	const { ask } = shield();
	for (const id of [1, 2, 3]) await ask('request', { url: `https://ads.example/t.js?visitor=${id}`, resourceType: 'script' });
	expect(tab.trackers).toBe(3);
	expect(tab.blocked).toEqual([{ url: 'https://ads.example', reason: 'tracker' }]);
});

it('stops a request with a stored key and does not repeat the key in the list', async () => {
	const { ask } = shield();
	await expect(ask('request', { url: 'https://site.example/?k=stored-key-0123456789', resourceType: 'xhr' })).resolves.toEqual({ cancel: true });
	expect(tab.blocked).toEqual([{ url: 'https://site.example', reason: 'secret' }]);
});

describe('a known malware site', () => {
	const danger = 'https://bad.example/start';

	it('warns about the page and opens after the user goes on', async () => {
		const { ask } = shield();
		await expect(ask('request', { url: danger })).resolves.toEqual({ cancel: true });
		expect(tab.danger).toBe(danger);
		pass(tab);
		expect(loadURL).toHaveBeenCalledWith(danger);
		await expect(ask('request', { url: danger })).resolves.toEqual({ cancel: false });
		await expect(ask('request', { url: 'https://bad.example/b.js', resourceType: 'script' })).resolves.toEqual({ cancel: false });
	});

	it('does not warn about a part of a page, only blocks it', async () => {
		const { ask } = shield();
		await expect(ask('request', { url: danger, resourceType: 'image' })).resolves.toEqual({ cancel: true });
		expect(tab.danger).toBeUndefined();
	});

	it('cannot be passed while the assistant works in the tab', async () => {
		const { ask } = shield();
		await ask('request', { url: danger });
		acting.set('chat', 1);
		pass(tab);
		expect(tab.passed).toBeUndefined();
		expect(loadURL).not.toHaveBeenCalled();
		acting.clear();
		pass(tab);
		acting.set('chat', 1);
		await expect(ask('request', { url: danger })).resolves.toEqual({ cancel: true });
	});
});

it('sends other sites no cookies and takes none from them', async () => {
	const { ask } = shield();
	const requestHeaders = { Cookie: 'a=1', Accept: '*/*' };
	const responseHeaders = { 'set-cookie': ['a=1'], 'content-type': ['image/png'] };
	await expect(ask('send', { url: 'https://other.example/a.png', resourceType: 'image', requestHeaders })).resolves.toEqual({
		requestHeaders: { Accept: '*/*' },
	});
	await expect(ask('receive', { url: 'https://other.example/a.png', resourceType: 'image', responseHeaders })).resolves.toEqual({
		responseHeaders: { 'content-type': ['image/png'] },
	});
	await expect(ask('send', { url: 'https://cdn.site.example/a.png', resourceType: 'image', requestHeaders })).resolves.toEqual({ requestHeaders });
	await expect(ask('receive', { url: 'https://other.example/', resourceType: 'mainFrame', responseHeaders })).resolves.toEqual({});
});
