import fs from 'node:fs';
import { createServer, type AddressInfo, type Server } from 'node:net';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-connections-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;

import { connections } from '../../../../src/main/browser/connections';
import { acceptedProxy } from '../../../../src/main/browser/proxy';
import { findTor } from '../../../../src/main/browser/tor';

const file = path.join(root, 'browser', 'connections.json');
const servers: Server[] = [];

async function listen(answer: Buffer): Promise<string> {
	const server = createServer((socket) => {
		socket.on('error', () => undefined);
		socket.once('data', (data) => socket.write(data.equals(Buffer.from([5, 1, 0])) ? answer : Buffer.from('no')));
	});
	servers.push(server);
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	return `127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const read = (): object => {
	let value: object = {};
	jest.isolateModules(() => {
		value = jest.requireActual<typeof import('../../../../src/main/browser/connections')>('../../../../src/main/browser/connections').connections();
	});
	return value;
};

afterAll(() => {
	for (const server of servers) server.close();
	fs.rmSync(root, { recursive: true, force: true });
});

it('keeps the addresses over a restart, and none that is no proxy', () => {
	expect(connections()).toEqual({ tor: '', proxy: '' });
	connections({ tor: '127.0.0.1:9050', proxy: 'http://proxy.example:8080' });
	expect(read()).toEqual({ tor: '127.0.0.1:9050', proxy: 'http://proxy.example:8080' });
	fs.writeFileSync(file, JSON.stringify({ tor: 5, proxy: 'direct://' }));
	expect(read()).toEqual({ tor: '', proxy: '' });
	fs.writeFileSync(file, '{');
	expect(read()).toEqual({ tor: '', proxy: '' });
});

it.each([
	['socks5://127.0.0.1:1080', true],
	['http://proxy.example:8080', true],
	['https://[2001:db8::1]:443', true],
	['proxy.example:8080', false],
	['socks4://proxy.example:1080', false],
	['http://proxy.example', false],
	['http://user:pass@proxy.example:8080', false],
	['http://proxy.example:8080,direct://', false],
	['http://proxy.example:8080;https=evil.example:1', false],
])('takes %s as a proxy: %s', (value, accepted) => {
	expect(acceptedProxy(value)).toBe(accepted);
});

it('takes only a program that speaks as Tor does for Tor', async () => {
	connections({ tor: await listen(Buffer.from([5, 0])), proxy: '' });
	await expect(findTor()).resolves.toBe(connections().tor);
	connections({ tor: await listen(Buffer.from('HTTP/1.1 400')), proxy: '' });
	await expect(findTor()).resolves.toBeUndefined();
	connections({ tor: await listen(Buffer.from([5, 255])), proxy: '' });
	await expect(findTor()).resolves.toBeUndefined();
});

it('looks nowhere else when the address the user set does not answer', async () => {
	const address = await listen(Buffer.from([5, 0]));
	const server = servers.pop()!;
	await new Promise((resolve) => server.close(resolve));
	connections({ tor: address, proxy: '' });
	await expect(findTor()).resolves.toBeUndefined();
});
