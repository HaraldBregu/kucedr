import { once } from 'node:events';
import http from 'node:http';
import net, { type AddressInfo } from 'node:net';

// 127.0.0.1 stands in for a public address, so nothing leaves this computer.
const mockPublic = '127.0.0.1';
const mockLookup = jest.fn<{ address: string; family: number }[], [string]>();
jest.mock('../../../../src/main/private', () => {
	const { privateAddress } = jest.requireActual<{ privateAddress(address: string): boolean }>('../../../../src/main/private');
	return { privateAddress: (address: string) => address !== mockPublic && privateAddress(address) };
});
jest.mock('node:dns', () => ({
	...jest.requireActual('node:dns'),
	lookup: (host: string, _options: object, done: (error: Error | null, addresses: object[]) => void) => done(null, mockLookup(host)),
}));

import { openProxy } from '../../../../src/main/agent/sandbox/proxy';
import { upstream } from '../../../../src/main/agent/sandbox/upstream';

const servers: net.Server[] = [];
const seen: { url?: string; headers: http.IncomingHttpHeaders; body: string }[] = [];
let proxy: Awaited<ReturnType<typeof openProxy>>;
let credential: string;
let site: string;

const listen = async (server: net.Server): Promise<number> => {
	servers.push(server);
	server.listen(0, '127.0.0.1');
	await once(server, 'listening');
	return (server.address() as AddressInfo).port;
};
const through = (method: string, target: string, body = '', authorization = credential): Promise<{ status: number; body: string }> =>
	new Promise((resolve, reject) => {
		const headers = { host: 'site.example', ...(authorization ? { 'proxy-authorization': authorization } : {}) };
		const request = http.request({ host: '127.0.0.1', port: new URL(proxy.url).port, method, path: target, headers, agent: false }, (reply) => {
			let text = '';
			reply.on('data', (chunk) => (text += chunk)).on('end', () => resolve({ status: reply.statusCode!, body: text }));
		});
		request.on('error', reject).end(body);
	});
const tunnel = async (target: string, words: string, authorization = credential): Promise<string> => {
	const socket = net.connect(Number(new URL(proxy.url).port), '127.0.0.1');
	let text = '';
	socket.on('data', (chunk) => (text += chunk)).on('error', () => undefined);
	socket.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n${authorization ? `Proxy-Authorization: ${authorization}\r\n` : ''}\r\n`);
	socket.end(words);
	await once(socket, 'close');
	return text;
};

beforeEach(async () => {
	mockLookup.mockReturnValue([{ address: mockPublic, family: 4 }]);
	seen.length = 0;
	const port = await listen(
		http.createServer((request, response) => {
			let body = '';
			request.on('data', (chunk) => (body += chunk));
			request.on('end', () => {
				seen.push({ url: request.url, headers: request.headers, body });
				response.writeHead(201).end('hello');
			});
		})
	);
	site = `site.example:${port}`;
	proxy = await openProxy();
	const { username, password } = new URL(proxy.url);
	credential = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
});
afterEach(async () => {
	proxy.close();
	await Promise.all(servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))));
});

it('passes a request on, looks its name up once and keeps its own credential', async () => {
	await expect(through('POST', `http://${site}/a?b=1`, 'x'.repeat(100_000))).resolves.toEqual({ status: 201, body: 'hello' });
	expect(seen).toEqual([{ url: '/a?b=1', headers: expect.objectContaining({ host: 'site.example' }), body: 'x'.repeat(100_000) }]);
	expect(seen[0].headers).not.toHaveProperty('proxy-authorization');
	expect(mockLookup.mock.calls).toEqual([['site.example']]);
});

it('opens a tunnel that still answers after the program has said all', async () => {
	const port = await listen(
		net.createServer({ allowHalfOpen: true }, (socket) => {
			let text = '';
			socket.on('data', (chunk) => (text += chunk)).on('end', () => socket.end(`heard ${text}`));
		})
	);
	await expect(tunnel(`site.example:${port}`, 'hi')).resolves.toBe('HTTP/1.1 200 Connection Established\r\n\r\nheard hi');
	expect(mockLookup).toHaveBeenCalledTimes(1);
});

it.each([['10.0.0.1'], ['169.254.169.254'], ['::1']])('reaches nothing under a name that now leads to %s, alone or beside a public address', async (address) => {
	for (const addresses of [[address], [mockPublic, address]]) {
		mockLookup.mockReturnValue(addresses.map((item) => ({ address: item, family: net.isIP(item) })));
		await expect(through('GET', `http://${site}/`)).resolves.toEqual({ status: 502, body: '' });
		await expect(tunnel(site, 'GET / HTTP/1.1\r\nHost: a\r\n\r\n')).resolves.toBe('');
	}
	expect(seen).toEqual([]);
});

it('serves nobody without its credential', async () => {
	for (const wrong of ['', 'Basic a3VjZWRyOg==', `${credential}x`]) {
		await expect(through('GET', `http://${site}/`, '', wrong)).resolves.toEqual({ status: 403, body: '' });
		await expect(tunnel(site, 'x', wrong)).resolves.toBe('HTTP/1.1 403 Forbidden\r\n\r\n');
	}
	expect(mockLookup).not.toHaveBeenCalled();
	const other = await openProxy();
	expect(new URL(other.url).password).not.toBe(new URL(proxy.url).password);
	other.close();
});

it('refuses this computer and its network by name and by address, and what is no web address', async () => {
	for (const host of ['localhost', 'printer', 'nas.local', '10.0.0.1', '0x0a000001', '[::1]', '[::ffff:10.0.0.1]']) {
		expect([host, (await through('GET', `http://${host}/`)).status]).toEqual([host, 403]);
		expect([host, await tunnel(`${host}:22`, 'x')]).toEqual([host, 'HTTP/1.1 403 Forbidden\r\n\r\n']);
	}
	for (const target of ['/', 'ftp://site.example/', 'file:///etc/passwd']) expect([target, (await through('GET', target)).status]).toEqual([target, 403]);
	expect(mockLookup).not.toHaveBeenCalled();
});

it('answers for a site that is gone or speaks no HTTP, and works on', async () => {
	const port = await listen(net.createServer((socket) => socket.on('error', () => undefined).resume().end('HTTP/1.1 000 Nothing\r\nContent-Length: 0\r\n\r\n')));
	await expect(through('GET', `http://site.example:${port}/`)).resolves.toMatchObject({ status: 502 });
	mockLookup.mockReturnValueOnce([]);
	await expect(through('GET', 'http://gone.example/')).resolves.toMatchObject({ status: 502 });
	await expect(through('GET', `http://${site}/`)).resolves.toMatchObject({ status: 201 });
});

it('is gone once closed', async () => {
	proxy.close();
	await expect(through('GET', `http://${site}/`)).rejects.toThrow('ECONNREFUSED');
});

describe('the way out of a sandboxed command', () => {
	const NAMES = ['HTTP_PROXY', 'http_proxy', 'HTTPS_PROXY', 'https_proxy', 'NO_PROXY', 'no_proxy'];
	const before = { ...process.env };
	const own = 'http://own';
	const user = 'http://user:8080';

	beforeEach(() => {
		for (const name of NAMES) delete process.env[name];
	});
	afterAll(() => {
		for (const name of NAMES) delete process.env[name];
		Object.assign(process.env, before);
	});

	it.each<[Record<string, string>, object]>([
		[{}, { http: own, https: own, noProxy: '' }],
		[{ NO_PROXY: 'intranet.example' }, { http: own, https: own, noProxy: '' }],
		[{ HTTP_PROXY: user }, { http: user, https: user }],
		[{ https_proxy: 'user:8080' }, { http: own, https: 'user:8080' }],
		[{ HTTP_PROXY: user, HTTPS_PROXY: 'socks5://user:1080' }, { http: user, https: user }],
		[{ HTTP_PROXY: 'socks5://user:1080' }, { http: own, https: own, noProxy: '' }],
		[{ HTTP_PROXY: user, no_proxy: 'a.example, *' }, { http: own, https: own, noProxy: '' }],
	])('with %j is %j', (environment, expected) => {
		Object.assign(process.env, environment);
		expect(upstream(own)).toEqual(expected);
	});
});
