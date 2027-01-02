import type { Session } from 'electron';
import { rebound } from '../../../../src/main/shield/rebound';
import { outbound } from '../../../../src/main/shield/outbound';
import { verdict, type ShieldRequest } from '../../../../src/main/shield/verdict';
import { webrtc } from '../../../../src/main/shield/webrtc';
import { mainCall } from '../../../../src/shared/main_call';

jest.mock('../../../../src/main/shield/hosts', () => ({ hosts: () => new Set(['bad.example']) }));
jest.mock('../../../../src/main/shield/list', () => ({
	list: () => ({ block: new Map([['ads.example', new Set(['script'])]]), allow: new Map() }),
}));
jest.mock('../../../../src/main/shield/secrets', () => ({ storedSecrets: () => [] }));

const request = (url: string, change: Partial<ShieldRequest> = {}): ShieldRequest => ({
	url,
	method: 'GET',
	resourceType: 'mainFrame',
	...change,
});
const page = 'https://site.example/';

describe('the local network', () => {
	it('opens for the user and for local pages, and stays closed to a public page', () => {
		expect(verdict(request('http://192.168.1.1/'), false, '')).toBeUndefined();
		expect(verdict(request('http://localhost:3000/api', { resourceType: 'xhr', initiatorOrigin: 'http://localhost:3000' }), false, page)).toBeUndefined();
		for (const resourceType of ['xhr', 'image', 'subFrame', 'webSocket'])
			expect(verdict(request('http://192.168.1.1/set', { resourceType, initiatorOrigin: 'https://site.example' }), false, page)).toBe('local');
		expect(verdict(request('ws://127.0.0.1:9222/', { resourceType: 'webSocket', initiatorOrigin: 'https://site.example' }), false, page)).toBe('local');
	});

	it('lets a public page link there but not send a form there', () => {
		const from = { initiatorOrigin: 'https://site.example' };
		expect(verdict(request('http://router/', from), false, page)).toBeUndefined();
		expect(verdict(request('http://router/', { ...from, method: 'POST' }), false, page)).toBe('local');
	});

	it('takes a page without an address of its own for a public one', () => {
		expect(verdict(request('http://router/a.png', { resourceType: 'image', initiatorOrigin: 'null' }), false, page)).toBe('local');
	});

	it('is never reached over Tor, a proxy or a VPN', () => {
		expect(verdict(request('http://localhost:3000/'), true, '')).toBe('local');
		expect(verdict(request('http://10.0.0.1/', { initiatorOrigin: 'http://10.0.0.1' }), true, '')).toBe('local');
	});
});

it('keeps onion addresses to routed tabs', () => {
	expect(verdict(request('http://abc.onion/'), false, '')).toBe('onion');
	expect(verdict(request('https://a.b.ONION./', { resourceType: 'image' }), false, page)).toBe('onion');
	expect(verdict(request('http://abc.onion/'), true, '')).toBeUndefined();
	expect(verdict(request('http://onion.example/'), false, '')).toBeUndefined();
});

it('blocks trackers and malware sites on every route', () => {
	for (const routed of [false, true]) {
		expect(verdict(request('https://ads.example/a.js', { resourceType: 'script' }), routed, page)).toBe('tracker');
		expect(verdict(request('https://bad.example/'), routed, '')).toBe('dangerous');
		expect(verdict(request('https://fine.example/'), routed, '')).toBeUndefined();
	}
});

it('looks only at requests that leave for the network', () => {
	expect(verdict(request('data:text/html,hi'), false, '')).toBeUndefined();
	expect(verdict(request('not a url'), false, '')).toBeUndefined();
});

it('hides the local address in calls of routed tabs', () => {
	expect(webrtc(true)).toBe('disable_non_proxied_udp');
	expect(webrtc(false)).toBe('default_public_interface_only');
});

it('counts the tools that can carry text off this computer', () => {
	for (const id of ['bash', 'fetch_web_page', 'mcp__mail__send', 'mdl__image', 'channels', 'setup', 'board_post']) expect(outbound(id)).toBe(true);
	expect(outbound('bot', 'send')).toBe(true);
	expect(outbound('bot', 'list')).toBe(false);
	expect(outbound(mainCall('channel_send', {}).name)).toBe(true);
	expect(outbound('board_read')).toBe(false);
	expect(outbound('read', 'create')).toBe(false);
	expect(outbound('read')).toBe(false);
});

describe('a public name that turns private', () => {
	const answers = new Map<string, string[] | Error>();
	const browsing = {
		resolveHost: async (host: string) => {
			const answer = answers.get(host);
			if (!answer || answer instanceof Error) throw answer ?? new Error('ERR_NAME_NOT_RESOLVED');
			return { endpoints: answer.map((address) => ({ address })) };
		},
	} as unknown as Session;

	beforeEach(() => answers.clear());

	it('is closed to a page loaded from the public internet', async () => {
		answers.set('one.example', ['203.0.113.9']);
		await expect(rebound(browsing, request('https://one.example/'))).resolves.toBe(false);
		answers.set('one.example', ['192.168.1.1']);
		const again = request('https://one.example/admin', { resourceType: 'xhr', initiatorOrigin: 'https://one.example' });
		await expect(rebound(browsing, again)).resolves.toBe(true);
		for (let tries = 0; tries < 2; tries += 1) await expect(rebound(browsing, { ...again, resourceType: 'mainFrame' })).resolves.toBe(true);
		await expect(rebound(browsing, request('https://one.example/'))).resolves.toBe(false);
	});

	it('takes no form a public page sends there, and opens a link to it', async () => {
		answers.set('form.example', ['10.0.0.4']);
		const from = { initiatorOrigin: 'https://site.example' };
		await expect(rebound(browsing, request('https://form.example/', { ...from, method: 'POST' }))).resolves.toBe(true);
		for (let tries = 0; tries < 2; tries += 1) await expect(rebound(browsing, request('https://form.example/', from))).resolves.toBe(false);
	});

	it('is closed when only one of its addresses is private', async () => {
		answers.set('two.example', ['203.0.113.9', '10.0.0.4']);
		await expect(
			rebound(browsing, request('https://two.example/x', { resourceType: 'image', initiatorOrigin: 'https://site.example' }))
		).resolves.toBe(true);
	});

	it('opens when the user goes there, and then for the pages it served', async () => {
		answers.set('intranet.example', ['10.0.0.4']);
		await expect(rebound(browsing, request('https://intranet.example/'))).resolves.toBe(false);
		await expect(
			rebound(browsing, request('https://intranet.example/api', { resourceType: 'xhr', initiatorOrigin: 'https://intranet.example' }))
		).resolves.toBe(false);
		answers.set('frame.example', ['10.0.0.5']);
		await expect(rebound(browsing, request('https://frame.example/', { resourceType: 'subFrame', initiatorOrigin: 'https://intranet.example' }))).resolves.toBe(false);
		await expect(rebound(browsing, request('https://frame.example/api', { resourceType: 'xhr', initiatorOrigin: 'https://frame.example' }))).resolves.toBe(false);
	});

	it('looks up nothing for an address or a local name', async () => {
		const resolveHost = jest.fn();
		const quiet = { resolveHost } as unknown as Session;
		for (const url of ['http://192.168.1.1/', 'http://router/', 'http://[::1]/', 'data:text/plain,x'])
			await expect(rebound(quiet, request(url, { resourceType: 'image', initiatorOrigin: 'https://site.example' }))).resolves.toBe(false);
		expect(resolveHost).not.toHaveBeenCalled();
	});

	it('goes by what it knew when the name cannot be looked up', async () => {
		answers.set('known.example', ['10.0.0.4']);
		await rebound(browsing, request('https://known.example/'));
		answers.delete('known.example');
		const from = { resourceType: 'image', initiatorOrigin: 'https://site.example' };
		await expect(rebound(browsing, request('https://known.example/a.png', from))).resolves.toBe(true);
		await expect(rebound(browsing, request('https://unknown.example/a.png', from))).resolves.toBe(false);
	});
});
