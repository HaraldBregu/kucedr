const httpsRequest = jest.fn();
const publicUrl = jest.fn();

jest.mock('node:https', () => ({ request: httpsRequest }));
jest.mock('../../../src/main/public', () => ({ publicUrl }));

import { Readable } from 'node:stream';
import { brotliCompressSync, deflateSync, gzipSync } from 'node:zlib';
import { publicRequest } from '../../../src/main/request';

it('connects to the validated address while preserving the public TLS identity', async () => {
	publicUrl.mockResolvedValue({
		url: new URL('https://example.com/page?q=1'),
		address: '93.184.216.34',
		family: 4,
	});
	httpsRequest.mockImplementation((options, callback) => {
		const response = Readable.from([Buffer.from('ok')]) as Readable & {
			headers: Record<string, string>;
			statusCode: number;
			statusMessage: string;
		};
		response.headers = { 'content-type': 'text/plain' };
		response.statusCode = 200;
		response.statusMessage = 'OK';
		callback(response);
		return { once: jest.fn(), end: jest.fn() };
	});

	const { response } = await publicRequest('https://example.com/page?q=1');

	expect(httpsRequest).toHaveBeenCalledWith(
		expect.objectContaining({
			hostname: '93.184.216.34',
			family: 4,
			path: '/page?q=1',
			servername: 'example.com',
			headers: { Host: 'example.com' },
		}),
		expect.any(Function)
	);
	await expect(response.text()).resolves.toBe('ok');
});

it('rejects invalid response statuses without throwing from the response callback', async () => {
	publicUrl.mockResolvedValue({
		url: new URL('https://example.com'),
		address: '93.184.216.34',
		family: 4,
	});
	httpsRequest.mockImplementation((_options, callback) => {
		const response = Object.assign(Readable.from([]), {
			headers: {},
			statusCode: 600,
			statusMessage: 'Invalid',
		});
		queueMicrotask(() => callback(response));
		return { once: jest.fn(), end: jest.fn() };
	});
	await expect(publicRequest('https://example.com')).rejects.toThrow('status');
});

it.each([204, 205, 304])('accepts a response without a body for status %s', async (statusCode) => {
	publicUrl.mockResolvedValue({
		url: new URL('https://example.com'),
		address: '93.184.216.34',
		family: 4,
	});
	httpsRequest.mockImplementation((_options, callback) => {
		const response = Object.assign(Readable.from([]), {
			headers: {},
			statusCode,
			statusMessage: '',
		});
		queueMicrotask(() => callback(response));
		return { once: jest.fn(), end: jest.fn() };
	});
	const { response } = await publicRequest('https://example.com');
	expect(response.status).toBe(statusCode);
	expect(response.body).toBeNull();
});

describe('a page that comes compressed although nobody asked for it', () => {
	const text = 'Grüße from the page. '.repeat(500);
	const get = async (body: Buffer, encoding: string): Promise<Response> => {
		publicUrl.mockResolvedValue({ url: new URL('https://example.com'), address: '93.184.216.34', family: 4 });
		httpsRequest.mockImplementation((_options, callback) => {
			const headers = { 'content-encoding': encoding, 'content-length': String(body.length), 'content-type': 'text/plain' };
			queueMicrotask(() => callback(Object.assign(Readable.from([body]), { headers, statusCode: 200, statusMessage: 'OK' })));
			return { once: jest.fn(), end: jest.fn() };
		});
		return (await publicRequest('https://example.com')).response;
	};

	it.each([
		['gzip', gzipSync],
		['X-GZip', gzipSync],
		['deflate', deflateSync],
		['br', brotliCompressSync],
	])('is read as its text, sent as %s', async (encoding, pack) => {
		const response = await get(pack(Buffer.from(text)), encoding);
		expect(Object.fromEntries(response.headers)).toEqual({ 'content-type': 'text/plain' });
		expect(await response.text()).toBe(text);
	});

	it('gives what came of it when it is cut off', async () => {
		const packed = gzipSync(Buffer.from(Array.from({ length: 5000 }, (_, line) => `Line ${line * 7919}`).join('\n')));
		const read = await (await get(packed.subarray(0, packed.length / 2), 'gzip')).text();
		expect(read).toMatch(/^Line 0\nLine 7919\n/);
	});

	it('says what is wrong when it is not what it claims', async () => {
		await expect((await get(Buffer.from('plain text'), 'gzip')).text()).rejects.toThrow('incorrect header check');
	});

	it('is left as it is when the way it was sent is unknown', async () => {
		const response = await get(Buffer.from('ok'), 'zstd');
		expect(response.headers.get('content-encoding')).toBe('zstd');
		expect(await response.text()).toBe('ok');
	});
});
