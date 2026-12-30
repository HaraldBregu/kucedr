import { createCipheriv, createHash, pbkdf2Sync } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const mockSet = jest.fn(async (_cookie: { name: string; url: string }) => undefined);
const mockFlush = jest.fn(async () => undefined);
const mockPartition = jest.fn((_partition: string) => ({ cookies: { set: mockSet, flushStore: mockFlush } }));
const mockExecFile = jest.fn();
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-signins-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;

jest.mock('electron', () => ({
	session: { fromPartition: (partition: string) => mockPartition(partition) },
	safeStorage: {
		isEncryptionAvailable: () => true,
		getSelectedStorageBackend: () => 'gnome_libsecret',
		encryptString: (value: string) => Buffer.from(value),
		decryptString: (value: Buffer) => value.toString(),
	},
}));
jest.mock('node:child_process', () => ({
	...jest.requireActual<typeof import('node:child_process')>('node:child_process'),
	execFile: (...args: unknown[]) => mockExecFile(...args),
}));

import { carryOver, oldAgentProfile } from '../../../../src/main/browser/carry';
import { readChromiumCookies, readChromiumLogins, readFirefoxCookies } from '../../../../src/main/browser/chromium';
import { importSignIns, signInStore } from '../../../../src/main/browser/signins';
import { listLogins, secretFor } from '../../../../src/main/browser/passwords';
import { phrase } from '../../../../src/main/phrase';

const platform = process.platform;
const at = (name: NodeJS.Platform): void => void Object.defineProperty(process, 'platform', { value: name });
const key = pbkdf2Sync('peanuts', 'saltysalt', 1, 16, 'sha1');
const macKey = (password: string): Buffer => pbkdf2Sync(password, 'saltysalt', 1003, 16, 'sha1');
const sha = (host: string): Buffer => createHash('sha256').update(host).digest();
const later = Math.floor(Date.now() / 1000) + 86_400;
let profile: string;
let count = 0;

function encrypt(value: string | Buffer, using = key, prefix = 'v10'): Buffer {
	const cipher = createCipheriv('aes-128-cbc', using, Buffer.alloc(16, ' '));
	return Buffer.concat([Buffer.from(prefix), cipher.update(value), cipher.final()]);
}

interface Row {
	host: string;
	name: string;
	value?: string;
	sealed?: Buffer;
	path?: string;
	expires?: number;
	secure?: number;
	httpOnly?: number;
	sameSite?: number;
	partition?: string;
}

function cookies(version: number, rows: Row[], file = path.join(profile, 'Network', 'Cookies')): void {
	fs.mkdirSync(path.dirname(file), { recursive: true });
	const database = new DatabaseSync(file);
	database.exec('CREATE TABLE meta (key TEXT, value TEXT)');
	database.exec(`INSERT INTO meta VALUES ('version', '${version}')`);
	database.exec(
		'CREATE TABLE cookies (host_key TEXT, name TEXT, value TEXT, encrypted_value BLOB, path TEXT, expires_utc INTEGER, is_secure INTEGER, is_httponly INTEGER, samesite INTEGER, top_frame_site_key TEXT)'
	);
	const insert = database.prepare('INSERT INTO cookies VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
	for (const row of rows)
		insert.run(
			row.host,
			row.name,
			row.value ?? '',
			row.sealed ?? Buffer.alloc(0),
			row.path ?? '/',
			row.expires === undefined ? 0 : BigInt(row.expires + 11_644_473_600) * 1_000_000n,
			row.secure ?? 1,
			row.httpOnly ?? 1,
			row.sameSite ?? 1,
			row.partition ?? ''
		);
	database.close();
}

beforeEach(() => {
	at('linux');
	mockSet.mockImplementation(async () => undefined);
	profile = path.join(root, `profile-${(count += 1)}`);
	fs.mkdirSync(profile, { recursive: true });
});
afterEach(() => at(platform));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe('cookies of Chrome', () => {
	it('come over with their site, path, end and limits', () => {
		cookies(23, [
			{ host: '.a.example', name: 'sid', sealed: encrypt('secret'), path: '/app', expires: later },
			{ host: 'b.example', name: 'plain', value: 'open', secure: 0, httpOnly: 0, sameSite: 0 },
			{ host: 'c.example', name: 'strict', value: 'x', sameSite: 2 },
			{ host: 'd.example', name: 'unset', value: 'x', sameSite: -1 },
			{ host: 'e.example', name: 'none', value: 'x', sameSite: 0 },
		]);
		expect(readChromiumCookies(profile, key)).toEqual([
			{ url: 'https://a.example/app', domain: '.a.example', name: 'sid', value: 'secret', path: '/app', secure: true, httpOnly: true, sameSite: 'lax', expirationDate: later },
			{ url: 'http://b.example/', name: 'plain', value: 'open', path: '/', secure: false, httpOnly: false, sameSite: 'unspecified' },
			expect.objectContaining({ name: 'strict', sameSite: 'strict' }),
			expect.objectContaining({ name: 'unset', sameSite: 'unspecified' }),
			expect.objectContaining({ name: 'none', sameSite: 'no_restriction', secure: true }),
		]);
	});

	it('leaves out ended, partitioned and unreadable ones', () => {
		cookies(23, [
			{ host: 'a.example', name: 'ended', value: 'x', expires: later - 200_000 },
			{ host: 'a.example', name: 'framed', value: 'x', partition: 'https://other.example' },
			{ host: 'a.example', name: 'windows', sealed: encrypt('x', key, 'v20') },
			{ host: 'a.example', name: 'other-key', sealed: encrypt('secret', macKey('other')) },
			{ host: 'a.example', name: 'kept', value: 'x' },
		]);
		expect(readChromiumCookies(profile, key).map(({ name }) => name)).toEqual(['kept']);
	});

	it('of a newer version are taken only when they belong to the site they name', () => {
		cookies(24, [
			{ host: 'a.example', name: 'good', sealed: encrypt(Buffer.concat([sha('a.example'), Buffer.from('secret')])) },
			{ host: 'a.example', name: 'moved', sealed: encrypt(Buffer.concat([sha('b.example'), Buffer.from('secret')])) },
		]);
		expect(readChromiumCookies(profile, key).map(({ name, value }) => [name, value])).toEqual([['good', 'secret']]);
	});

	it('are found in the older place, and none in an empty profile', () => {
		expect(readChromiumCookies(profile, key)).toEqual([]);
		cookies(10, [{ host: 'a.example', name: 'old', value: 'x' }], path.join(profile, 'Cookies'));
		expect(readChromiumCookies(profile, key)).toHaveLength(1);
	});
});

it('reads the cookies of Firefox, outside its containers', () => {
	const database = new DatabaseSync(path.join(profile, 'cookies.sqlite'));
	database.exec(
		'CREATE TABLE moz_cookies (host TEXT, name TEXT, value TEXT, path TEXT, expiry INTEGER, isSecure INTEGER, isHttpOnly INTEGER, sameSite INTEGER, originAttributes TEXT)'
	);
	database.exec(
		`INSERT INTO moz_cookies VALUES
			('.a.example', 'sid', 'secret', '/', ${later}, 1, 1, 1, ''),
			('a.example', 'milliseconds', 'x', '/', ${later * 1000}, 1, 0, 2, ''),
			('a.example', 'ended', 'x', '/', ${later - 200_000}, 1, 0, 0, ''),
			('a.example', 'container', 'x', '/', ${later}, 1, 0, 0, '^userContextId=1')`
	);
	database.close();
	expect(readFirefoxCookies(profile)).toEqual([
		expect.objectContaining({ name: 'sid', domain: '.a.example', sameSite: 'lax', expirationDate: later }),
		expect.objectContaining({ name: 'milliseconds', sameSite: 'strict', expirationDate: later }),
	]);
	expect(signInStore(profile)).toBe('firefox');
});

it('reads saved logins of Chrome, without excluded sites and apps', () => {
	const database = new DatabaseSync(path.join(profile, 'Login Data'));
	database.exec('CREATE TABLE logins (origin_url TEXT, username_value TEXT, password_value BLOB, blacklisted_by_user INTEGER)');
	const insert = database.prepare('INSERT INTO logins VALUES (?, ?, ?, ?)');
	insert.run('https://a.example/', 'sam', encrypt('pässword'), 0);
	insert.run('https://never.example/', '', encrypt(''), 1);
	insert.run('android://hash@com.example/', 'sam', encrypt('app'), 0);
	insert.run('https://b.example/', 'sam', encrypt('x', key, 'v20'), 0);
	database.close();
	expect(readChromiumLogins(profile, key)).toEqual([{ url: 'https://a.example/', username: 'sam', password: 'pässword' }]);
});

describe('bringing sign-ins over', () => {
	it('puts them into the tabs of the workspace and counts only the ones taken', async () => {
		cookies(23, [
			{ host: 'a.example', name: 'one', value: 'x' },
			{ host: 'a.example', name: 'refused', value: 'x' },
			{ host: 'b.example', name: 'two', value: 'x' },
		]);
		mockSet.mockImplementation(async ({ name }) => {
			if (name === 'refused') throw new Error('blocked');
		});
		await expect(importSignIns(profile, 'Chrome', new Map())).resolves.toBe(2);
		expect(mockPartition).toHaveBeenCalledWith('persist:agent-browser');
		expect(mockFlush).toHaveBeenCalledTimes(1);
	});

	it('asks the Mac keychain for the item of that browser, once for all its profiles', async () => {
		at('darwin');
		cookies(23, [{ host: 'a.example', name: 'sid', sealed: encrypt('secret', macKey('from keychain')) }]);
		mockExecFile.mockImplementation((_file, args: string[], _options, done) =>
			args.includes('Brave Safe Storage') ? done(null, 'from keychain\n') : done(new Error('not found'), '')
		);
		const keys = new Map<string, Promise<Buffer>>();
		await expect(importSignIns(profile, 'Brave Browser', keys)).resolves.toBe(1);
		await expect(importSignIns(profile, 'Brave Browser', keys)).resolves.toBe(1);
		expect(mockExecFile.mock.calls.map(([, args]) => args.at(-1))).toEqual(['Brave Browser Safe Storage', 'Brave Safe Storage']);
		expect(mockSet).toHaveBeenCalledWith(expect.objectContaining({ value: 'secret' }));
	});

	it('says which keychain item was refused', async () => {
		at('darwin');
		cookies(23, [{ host: 'a.example', name: 'sid', value: 'x' }]);
		mockExecFile.mockImplementation((_file, _args, _options, done) => done(new Error('denied'), ''));
		await expect(importSignIns(profile, 'Chrome', new Map())).rejects.toThrow(phrase('keychainRefused', { service: 'Chrome Safe Storage' }));
		expect(mockSet).not.toHaveBeenCalled();
	});

	it('leaves the cookies of Chrome on Windows alone', async () => {
		cookies(23, [{ host: 'a.example', name: 'sid', value: 'x' }]);
		expect(signInStore(profile)).toBe('chromium');
		at('win32');
		expect(signInStore(profile)).toBeUndefined();
		await expect(importSignIns(profile, 'Chrome', new Map())).resolves.toBe(0);
	});
});

describe('the earlier browser of the assistant', () => {
	const directory = path.join(root, 'agent-browser');

	afterEach(() => fs.rmSync(directory, { recursive: true, force: true }));

	it('hands its logins and sign-ins to the pane', async () => {
		profile = path.join(directory, 'Default');
		cookies(23, [{ host: 'a.example', name: 'sid', sealed: encrypt('secret') }]);
		const database = new DatabaseSync(path.join(profile, 'Login Data'));
		database.exec('CREATE TABLE logins (origin_url TEXT, username_value TEXT, password_value BLOB, blacklisted_by_user INTEGER)');
		database.prepare('INSERT INTO logins VALUES (?, ?, ?, ?)').run('https://a.example/', 'sam', encrypt('one'), 0);
		database.close();
		expect(oldAgentProfile()).toBe(directory);
		await expect(carryOver()).resolves.toEqual({ logins: 1, signIns: 1 });
		expect(secretFor(listLogins()[0].id)?.password.toString()).toBe('one');
	});

	it('says so when it is not there, or cannot be read on Windows', async () => {
		await expect(carryOver()).rejects.toThrow(phrase('agentProfileNone'));
		fs.mkdirSync(path.join(directory, 'Default'), { recursive: true });
		at('win32');
		await expect(carryOver()).rejects.toThrow(phrase('agentProfileWindows'));
	});
});
