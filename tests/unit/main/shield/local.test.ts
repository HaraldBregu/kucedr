import { local } from '../../../../src/main/shield/local';
import { privateAddress } from '../../../../src/main/private';

it.each([
	'localhost',
	'LOCALHOST',
	'app.localhost',
	'localhost.',
	'printer',
	'nas.local',
	'router.home.arpa',
	'127.0.0.1',
	'10.0.0.8',
	'172.16.4.4',
	'172.31.255.255',
	'192.168.1.1',
	'169.254.169.254',
	'100.64.0.1',
	'0.0.0.0',
	'[::1]',
	'[::]',
	'[fe80::1]',
	'[fd12:3456::1]',
	'[::ffff:7f00:1]',
	'[::ffff:c0a8:101]',
])('takes %s for this machine or the local network', (host) => {
	expect(local(host)).toBe(true);
});

it.each([
	'example.com',
	'localhost.example.com',
	'mylocal.com',
	'172.32.0.1',
	'8.8.8.8',
	'[2606:4700::1111]',
	'[::ffff:808:808]',
])('takes %s for the public internet', (host) => {
	expect(local(host)).toBe(false);
});

it('judges every way of writing a loopback address as the browser would open it', () => {
	for (const written of ['http://2130706433/', 'http://0x7f.1/', 'http://017700000001/', 'http://127.1/', 'http://[::ffff:127.0.0.1]/'])
		expect(local(new URL(written).hostname)).toBe(true);
});

it('treats an answer that is no address as private, so it is never connected to', () => {
	expect(privateAddress('not-an-address')).toBe(true);
	expect(privateAddress('::ffff:10.1.2.3')).toBe(true);
	expect(privateAddress('::ffff:1.1.1.1')).toBe(false);
	expect(privateAddress('64:ff9b::a00:1')).toBe(true);
});
