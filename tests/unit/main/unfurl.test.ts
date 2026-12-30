import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

const data = mkdtempSync(path.join(tmpdir(), 'kucedr-unfurl-'));
process.env.KUCEDR_E2E_DATA_ROOT = data;
const lookup = jest.fn();
const httpsRequest = jest.fn();
jest.mock('node:dns/promises', () => ({ lookup: (...args: unknown[]) => lookup(...args) }));
jest.mock('node:https', () => ({ ...jest.requireActual('node:https'), request: (...args: unknown[]) => httpsRequest(...args) }));

import { unfurlUrl } from '../../../src/main/unfurl';
import { setWorkspaceRoute } from '../../../src/main/workspaces/route';

type Page = { status?: number; headers?: Record<string, string>; body?: string };
let pages: Record<string, Page>;
const asked = (): string[] => httpsRequest.mock.calls.map(([options]) => `${options.headers.Host}${options.path}`);

beforeEach(() => {
	pages = {};
	lookup.mockImplementation(async (host: string) => [{ address: host.startsWith('inside') ? '10.0.0.1' : '93.184.216.34', family: 4 }]);
	httpsRequest.mockImplementation((options, answer) => {
		const { status = 200, headers = {}, body = '' } = pages[`${options.headers.Host}${options.path}`] ?? { status: 404 };
		queueMicrotask(() =>
			answer(Object.assign(Readable.from([Buffer.from(body)]), { statusCode: status, statusMessage: '', headers: { 'content-type': 'text/html', ...headers } }))
		);
		return { once: jest.fn(), end: jest.fn() };
	});
});
afterAll(() => rmSync(data, { recursive: true, force: true }));

it('reads the title, text and pictures of a page', async () => {
	pages['example.com/post'] = {
		body: `<html><head><title>Plain</title>
			<meta content="Tea &amp; <coffee>" property="og:title">
			<meta name='description' content='About tea'>
			<meta property="og:image" content="/pictures/tea.png">
			<link rel="shortcut icon" href="https://cdn.example.com/icon.png"></head></html>`,
	};

	await expect(unfurlUrl('https://example.com/post')).resolves.toEqual({
		title: 'Tea & <coffee>',
		description: 'About tea',
		image: 'https://example.com/pictures/tea.png',
		favicon: 'https://cdn.example.com/icon.png',
	});
});

it('falls back to the title tag and then to the name of the site', async () => {
	pages['example.com/one'] = { body: '<title> One </title>' };
	pages['example.com/two'] = { body: '<p>no title</p>' };

	await expect(unfurlUrl('https://example.com/one')).resolves.toMatchObject({ title: 'One', image: '', favicon: 'https://example.com/favicon.ico' });
	await expect(unfurlUrl('https://example.com/two')).resolves.toMatchObject({ title: 'example.com', description: '' });
});

it('follows a redirect but never into the local network', async () => {
	pages['example.com/old'] = { status: 301, headers: { location: '/new' } };
	pages['example.com/new'] = { body: '<title>New</title>' };
	pages['example.com/trap'] = { status: 302, headers: { location: 'https://inside.example/admin' } };
	pages['example.com/loop'] = { status: 302, headers: { location: 'http://127.0.0.1:8080/' } };

	await expect(unfurlUrl('https://example.com/old')).resolves.toMatchObject({ title: 'New' });
	await expect(unfurlUrl('https://example.com/trap')).rejects.toThrow('Private');
	await expect(unfurlUrl('https://example.com/loop')).rejects.toThrow();
	expect(asked()).toEqual(['example.com/old', 'example.com/new', 'example.com/trap', 'example.com/loop']);
});

it('gives up on endless redirects', async () => {
	pages['example.com/a'] = { status: 302, headers: { location: '/a' } };

	await expect(unfurlUrl('https://example.com/a')).rejects.toThrow('Too many redirects');
	expect(asked()).toHaveLength(6);
});

it.each([
	['a missing page', { status: 404 }, '404'],
	['a file', { headers: { 'content-type': 'application/pdf' }, body: '%PDF' }, 'HTML'],
	['a page that says it is too large', { headers: { 'content-length': '1000001' } }, 'too large'],
	['a page that is too large', { body: 'x'.repeat(1_000_001) }, 'too large'],
])('refuses %s', async (_name, page, reason) => {
	pages['example.com/page'] = page;

	await expect(unfurlUrl('https://example.com/page')).rejects.toThrow(reason);
});

it.each(['tor', 'proxy', 'vpn'] as const)('asks nobody in a workspace that connects through %s', async (route) => {
	setWorkspaceRoute('default', route);
	try {
		await expect(unfurlUrl('https://example.com/post')).rejects.toThrow('previews are off');
		expect(lookup).not.toHaveBeenCalled();
	} finally {
		setWorkspaceRoute('default', 'direct');
	}
});

it('does not send an address that carries personal data', async () => {
	await expect(unfurlUrl('https://example.com/?mail=anna%40example.org')).rejects.toThrow('hidden');
	expect(lookup).not.toHaveBeenCalled();
});
