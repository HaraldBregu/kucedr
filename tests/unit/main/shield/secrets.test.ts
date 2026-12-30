import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-shield-secrets-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;

import { safeStorage } from 'electron';
import { CoderCredentials } from '../../../../src/main/coding/credentials';
import { setMcpServersState } from '../../../../src/main/mcp/mcp_store_state';
import { pluginsStore } from '../../../../src/main/plugins/plugins_store';
import { providersStore, setDatabaseProvidersState, setModelProvidersState, setSearchEngines } from '../../../../src/main/providers/providers_store';
import { check } from '../../../../src/main/shield/check';
import { leaks } from '../../../../src/main/shield/leaks';
import { scrub } from '../../../../src/main/shield/scrub';
import { storedSecrets } from '../../../../src/main/shield/secrets';
import { verdict } from '../../../../src/main/shield/verdict';

const account = path.join(root, 'settings', 'account.json');
let changes = 0;

const seal = (value: string): string => safeStorage.encryptString(value).toString('base64');
const provider = (id: string, apiKey: string) => ({ id, name: id, baseUrl: 'https://api.example', apiKey });

function changed(values: Record<string, string> = {}): void {
	fs.mkdirSync(path.dirname(account), { recursive: true });
	fs.writeFileSync(account, JSON.stringify({ values }));
	changes += 1;
	fs.utimesSync(account, new Date(), new Date(Date.now() + changes * 1_000));
}

const KEY = 'sk-provider-0123456789';

beforeAll(() => {
	fs.mkdirSync(path.join(root, 'providers'), { recursive: true });
	fs.writeFileSync(path.join(root, 'providers', 'settings.json'), '{}');
});

beforeEach(async () => {
	setModelProvidersState([provider('model', KEY)]);
	setDatabaseProvidersState([]);
	setSearchEngines([]);
	setMcpServersState([]);
	providersStore.set('storage', []);
	pluginsStore.set('secrets', {});
	fs.rmSync(path.join(root, 'coder'), { recursive: true, force: true });
	changed();
	await new Promise((resolve) => setTimeout(resolve, 2));
});

afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

it('knows every kind of key and token the app stores', () => {
	setDatabaseProvidersState([provider('database', 'database-key-0123456789')]);
	setSearchEngines([provider('search', 'search-key-0123456789')]);
	setMcpServersState([
		{
			id: 'mail',
			type: 'http',
			url: 'https://mcp.example',
			token: 'connector-token-0123456789',
			tokens: { access_token: 'connector-access-0123456789', token_type: 'Bearer' },
			settings: { apiKey: 'connector-setting-0123456789', region: 'eu' },
		} as never,
	]);
	providersStore.set('storage', [
		{ encryptedSecretAccessKey: seal('storage-secret-0123456789'), encryptedPassphrase: seal('storage-passphrase-0123456789') } as never,
	]);
	pluginsStore.set('secrets', { drive: { client_secret: seal('plugin-secret-0123456789') } });
	new CoderCredentials().set('openai', 'coder-key-0123456789');
	changed({ session: seal(JSON.stringify({ access_token: 'account-access-0123456789', refresh_token: 'account-refresh-0123456789', user: 'someone' })) });
	expect([...storedSecrets()].sort()).toEqual(
		[
			KEY,
			'account-access-0123456789',
			'account-refresh-0123456789',
			'coder-key-0123456789',
			'connector-access-0123456789',
			'connector-setting-0123456789',
			'connector-token-0123456789',
			'database-key-0123456789',
			'plugin-secret-0123456789',
			'search-key-0123456789',
			'storage-passphrase-0123456789',
			'storage-secret-0123456789',
		].sort()
	);
});

it('leaves out values that read like ordinary text', () => {
	setModelProvidersState([provider('short', 'short-key'), provider('words', 'a sentence with many words')]);
	changed();
	expect(storedSecrets()).toEqual([]);
});

it('goes on when one store cannot be opened', () => {
	pluginsStore.set('secrets', { broken: { key: seal('plugin-secret-0123456789') } });
	fs.mkdirSync(path.join(root, 'coder'));
	fs.writeFileSync(path.join(root, 'coder', 'credentials.json'), '{ not json');
	changed({ session: seal('not json either') });
	const open = jest.mocked(safeStorage.decryptString).getMockImplementation()!;
	jest.mocked(safeStorage.decryptString).mockImplementation((value: Buffer) => {
		if (value.toString('utf8').startsWith('plugin')) throw new Error('keystore closed');
		return open(value);
	});
	try {
		expect(storedSecrets()).toEqual([KEY]);
	} finally {
		jest.mocked(safeStorage.decryptString).mockImplementation(open);
	}
});

it('finds a stored key as it is and URL-encoded', () => {
	setModelProvidersState([provider('model', 'key/with+signs=0123')]);
	changed();
	expect(leaks('https://evil.example/?k=key/with+signs=0123')).toBe(true);
	expect(leaks(`https://evil.example/?k=${encodeURIComponent('key/with+signs=0123')}`)).toBe(true);
	expect(leaks('https://evil.example/?k=key/with')).toBe(false);
});

it('stars out keys in nested values and leaves everything else as it was', () => {
	const bytes = new Uint8Array([1, 2]);
	const stars = '*'.repeat(KEY.length);
	expect(scrub({ text: `a ${KEY} b`, list: [KEY, 3], inner: { key: KEY }, bytes, none: null })).toEqual({
		text: `a ${stars} b`,
		list: [stars, 3],
		inner: { key: stars },
		bytes,
		none: null,
	});
});

it('sends no request that carries a stored key in its address or its body', () => {
	const request = { method: 'POST', resourceType: 'xhr', url: 'https://site.example/api' };
	const top = 'https://site.example/';
	expect(verdict(request, false, top)).toBeUndefined();
	expect(verdict({ ...request, url: `https://site.example/api?k=${KEY}` }, false, top)).toBe('secret');
	expect(verdict({ ...request, uploadData: [{ bytes: Buffer.from('a=1') }, { bytes: Buffer.from(`k=${KEY}`) }] }, false, top)).toBe('secret');
	expect(verdict({ ...request, url: `wss://site.example/${KEY}`, resourceType: 'webSocket' }, true, top)).toBe('secret');
});

it('refuses a link preview whose address carries a key, also a percent-encoded one', () => {
	expect(() => check(new URL('https://site.example/page?id=7'))).not.toThrow();
	expect(() => check(new URL(`https://site.example/?k=${KEY}`))).toThrow('stored key');
	const encoded = [...KEY].map((letter) => `%${letter.charCodeAt(0).toString(16)}`).join('');
	expect(() => check(new URL(`https://site.example/?k=${encoded}`))).toThrow('stored key');
	expect(() => check(new URL('https://site.example/?bad=%E0%A4%A'))).not.toThrow();
});
