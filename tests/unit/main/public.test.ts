const lookup = jest.fn();
jest.mock('node:dns/promises', () => ({ lookup: (...args: unknown[]) => lookup(...args) }));

import { privateAddress } from '../../../src/main/private';
import { publicUrl } from '../../../src/main/public';

const answers = (...addresses: string[]): void =>
	void lookup.mockResolvedValue(addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })));

beforeEach(() => answers('93.184.216.34'));

it.each([
	'0.0.0.0',
	'10.1.2.3',
	'100.64.0.1',
	'127.0.0.1',
	'169.254.169.254',
	'172.16.0.1',
	'172.31.255.255',
	'192.168.1.1',
	'198.18.0.1',
	'224.0.0.1',
	'255.255.255.255',
	'::',
	'::1',
	'::ffff:127.0.0.1',
	'::ffff:c0a8:101',
	'64:ff9b::7f00:1',
	'2002:7f00:1::',
	'fd00::1',
	'fe80::1',
	'ff02::1',
	'not an address',
])('counts %s as private', (address) => {
	expect(privateAddress(address)).toBe(true);
});

it.each(['8.8.8.8', '172.15.0.1', '172.32.0.1', '100.128.0.1', '192.169.0.1', '2606:4700::1111', '::ffff:8.8.8.8'])(
	'counts %s as public',
	(address) => {
		expect(privateAddress(address)).toBe(false);
	}
);

it('names the address it checked, so that the request goes nowhere else', async () => {
	answers('2606:4700::1111', '93.184.216.34');

	await expect(publicUrl('https://Example.com/page?q=1')).resolves.toEqual({
		url: new URL('https://example.com/page?q=1'),
		address: '2606:4700::1111',
		family: 6,
	});
	expect(lookup).toHaveBeenCalledWith('example.com', { all: true, verbatim: true });
});

it.each([['10.0.0.1'], ['93.184.216.34', '127.0.0.1'], ['93.184.216.34', '::1'], []])(
	'refuses a public name that leads to a private address or to none',
	async (...addresses) => {
		answers(...addresses);

		await expect(publicUrl('https://rebind.example/')).rejects.toThrow('Private');
	}
);

it.each([
	['http://localhost:3000/', 'Private'],
	['http://printer.local/', 'Private'],
	['http://router/', 'Private'],
	['http://2130706433/', 'Private'],
	['http://0x7f.1/', 'Private'],
	['http://[::ffff:127.0.0.1]/', 'Private'],
	['http://169.254.169.254/latest/meta-data', 'Private'],
	['https://user:secret@example.com/', 'credentials'],
	['file:///etc/passwd', 'Unsupported'],
	['ftp://example.com/', 'Unsupported'],
	['http://abcdefgh.onion/', 'Onion'],
])('refuses %s before it asks for the address', async (url, reason) => {
	await expect(publicUrl(url)).rejects.toThrow(reason);
	expect(lookup).not.toHaveBeenCalled();
});
