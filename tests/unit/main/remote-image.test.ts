import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

const data = mkdtempSync(path.join(tmpdir(), 'kucedr-remote-image-'));
process.env.KUCEDR_E2E_DATA_ROOT = data;
const lookup = jest.fn();
const httpsRequest = jest.fn();
jest.mock('node:dns/promises', () => ({ lookup: (...args: unknown[]) => lookup(...args) }));
jest.mock('node:https', () => ({ ...jest.requireActual('node:https'), request: (...args: unknown[]) => httpsRequest(...args) }));

import { remoteImage } from '../../../src/main/remote_image';
import { setWorkspaceRoute } from '../../../src/main/workspaces/route';
import { REMOTE_IMAGES_OFF } from '../../../src/shared/remote';

type Page = { status?: number; type?: string; location?: string; body?: Buffer };
let pages: Record<string, Page>;
const asked = (): string[] => httpsRequest.mock.calls.map(([options]) => `${options.headers.Host}${options.path}`);

beforeEach(() => {
	pages = {};
	lookup.mockImplementation(async (host: string) => [{ address: host.startsWith('inside') ? '192.168.1.1' : '93.184.216.34', family: 4 }]);
	httpsRequest.mockImplementation((options, answer) => {
		const { status = 200, type = 'image/png', location, body = Buffer.from('picture') } = pages[`${options.headers.Host}${options.path}`] ?? { status: 404 };
		queueMicrotask(() =>
			answer(Object.assign(Readable.from([body]), { statusCode: status, statusMessage: '', headers: { 'content-type': type, ...(location ? { location } : {}) } }))
		);
		return { once: jest.fn(), end: jest.fn() };
	});
});
afterAll(() => rmSync(data, { recursive: true, force: true }));

it('brings a picture into the page as data', async () => {
	pages['example.com/a'] = { status: 302, location: 'https://cdn.example.com/a.webp' };
	pages['cdn.example.com/a.webp'] = { type: 'Image/WebP; charset=binary' };

	await expect(remoteImage('https://example.com/a')).resolves.toBe(`data:image/webp;base64,${Buffer.from('picture').toString('base64')}`);
});

it('never reaches into this computer or the local network', async () => {
	pages['example.com/a'] = { status: 302, location: 'https://inside.example.com/router.png' };
	pages['example.com/b'] = { status: 307, location: 'http://127.0.0.1:9000/b.png' };

	await expect(remoteImage('https://inside.example.com/a.png')).rejects.toThrow('Private');
	await expect(remoteImage('http://localhost/a.png')).rejects.toThrow();
	await expect(remoteImage('file:///etc/passwd')).rejects.toThrow();
	await expect(remoteImage('https://example.com/a')).rejects.toThrow('Private');
	await expect(remoteImage('https://example.com/b')).rejects.toThrow();
	expect(asked()).toEqual(['example.com/a', 'example.com/b']);
});

it('refuses an address that carries personal data', async () => {
	await expect(remoteImage('https://example.com/a.png?mail=anna%40example.org')).rejects.toThrow('hidden from the model');
	expect(asked()).toEqual([]);
});

it('refuses what is not a picture, is too large or never arrives', async () => {
	pages['example.com/page'] = { type: 'text/html' };
	pages['example.com/large'] = { body: Buffer.alloc(10 * 1024 * 1024 + 1) };
	pages['example.com/loop'] = { status: 302, location: '/loop' };

	await expect(remoteImage('https://example.com/page')).rejects.toThrow('did not return an image');
	await expect(remoteImage('https://example.com/gone')).rejects.toThrow('did not return an image');
	await expect(remoteImage('https://example.com/large')).rejects.toThrow('too large');
	await expect(remoteImage('https://example.com/loop')).rejects.toThrow('too many times');
});

it.each(['tor', 'proxy', 'vpn'] as const)('loads nothing in a workspace that goes through %s', async (route) => {
	setWorkspaceRoute('default', route as never);
	await expect(remoteImage('https://example.com/a.png')).rejects.toThrow(REMOTE_IMAGES_OFF);
	expect(asked()).toEqual([]);
	setWorkspaceRoute('default', 'direct' as never);
});
