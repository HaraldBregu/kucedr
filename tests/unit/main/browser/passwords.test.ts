import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-passwords-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;

import { phrase } from '../../../../src/main/phrase';

type Passwords = typeof import('../../../../src/main/browser/passwords');

const platform = process.platform;
const vault = path.join(root, 'settings', 'vault.json');
let folder: string;
let count = 0;

function start(directory = folder, id = 'default'): Passwords & { readonly keystore: jest.Mocked<typeof import('electron').safeStorage> } {
	let started!: Passwords & { readonly keystore: jest.Mocked<typeof import('electron').safeStorage> };
	jest.isolateModules(() => {
		started = attach(directory, id);
	});
	return started;
}

function attach(directory: string, id: string): Passwords & { readonly keystore: jest.Mocked<typeof import('electron').safeStorage> } {
	const { workspaceScope } = jest.requireActual<typeof import('../../../../src/main/workspaces/scope')>('../../../../src/main/workspaces/scope');
	const passwords = jest.requireActual<Passwords>('../../../../src/main/browser/passwords');
	const { safeStorage } = jest.requireActual<{ safeStorage: jest.Mocked<typeof import('electron').safeStorage> }>('electron');
	const workspace = { id, browser: directory } as never;
	return new Proxy(passwords, {
		get: (target, name) => {
			if (name === 'keystore') return safeStorage;
			const value = target[name as keyof Passwords] as unknown;
			return typeof value === 'function'
				? (...args: unknown[]) => workspaceScope.run(workspace, () => (value as (...args: unknown[]) => unknown)(...args))
				: value;
		},
	}) as never;
}

const store = (): string => path.join(folder, 'passwords.json');
const secret = (passwords: Passwords, id: string): string | undefined => passwords.secretFor(id)?.password.toString('utf8');
const login = (url: string, username: string, password: string) => ({ url, username, password });

beforeEach(() => {
	folder = path.join(root, `browser-${(count += 1)}`);
	fs.mkdirSync(folder, { recursive: true });
	fs.rmSync(vault, { force: true });
});

afterEach(() => {
	Object.defineProperty(process, 'platform', { value: platform });
	jest.useRealTimers();
});

afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe('the store on disk', () => {
	it('keeps no password in plain text and opens them again after a restart', () => {
		const passwords = start();
		expect(passwords.addLogins([login('https://a.example/login', 'sam', 'correct horse')])).toBe(1);
		const text = fs.readFileSync(store(), 'utf8');
		expect(text).toContain('a.example');
		expect(text).not.toContain('correct horse');
		expect(text).not.toContain(Buffer.from('correct horse').toString('base64'));
		const again = start();
		const [saved] = again.listLogins();
		expect(saved).toEqual({ id: expect.any(String), url: 'https://a.example/login', username: 'sam' });
		expect(again.secretFor(saved.id)).toEqual({ url: 'https://a.example/login', username: 'sam', password: Buffer.from('correct horse') });
	});

	it('does not open a password that was moved to another site or account in the file', () => {
		const passwords = start();
		passwords.addLogins([login('https://bank.example/', 'sam', 'money'), login('https://evil.example/', 'sam', 'other')]);
		const saved = JSON.parse(fs.readFileSync(store(), 'utf8'));
		const [bank, evil] = saved.logins;
		fs.writeFileSync(store(), JSON.stringify({ ...saved, logins: [{ ...bank, url: evil.url }, { ...evil, secret: bank.secret }] }));
		const again = start();
		expect(() => again.secretFor(bank.id)).toThrow();
		expect(() => again.secretFor(evil.id)).toThrow();
	});

	it.each([
		['cut short', '{"version":2,"logins":[{"id'],
		['of a later version', '{"version":3,"logins":[]}'],
		['without its list', '{"version":2}'],
	])('never writes over a store %s', (_name, content) => {
		fs.writeFileSync(store(), content);
		const passwords = start();
		expect(() => passwords.addLogins([login('https://a.example/', 'sam', 'one')])).toThrow(phrase('passwordsNotOverwritten'));
		expect(() => passwords.addLogin(login('https://a.example/', 'sam', 'one'))).toThrow();
		expect(() => passwords.setNever('https://a.example/', true)).toThrow(phrase('passwordsNotOverwritten'));
		expect(() => passwords.exportLogins()).toThrow();
		expect(passwords.offerFor('https://a.example', 'sam', Buffer.from('one'))).toBeUndefined();
		expect(fs.readFileSync(store(), 'utf8')).toBe(content);
	});

	it('keeps the copy from before the last change beside it', () => {
		const passwords = start();
		passwords.addLogins([login('https://a.example/', 'sam', 'one')]);
		const before = fs.readFileSync(store(), 'utf8');
		passwords.addLogins([login('https://b.example/', 'sam', 'two')]);
		expect(fs.readFileSync(`${store()}.bak`, 'utf8')).toBe(before);
	});

	it('saves nothing without a system keystore', () => {
		const passwords = start();
		passwords.keystore.isEncryptionAvailable.mockReturnValue(false);
		expect(passwords.passwordsAvailable()).toBe(false);
		expect(() => passwords.addLogins([login('https://a.example/', 'sam', 'one')])).toThrow(phrase('keystoreUnsafe'));
		expect(fs.existsSync(store())).toBe(false);
	});

	it('does not take the plain text keystore of Linux for a safe one', () => {
		Object.defineProperty(process, 'platform', { value: 'linux' });
		const passwords = start();
		passwords.keystore.getSelectedStorageBackend.mockReturnValue('basic_text');
		expect(passwords.passwordsAvailable()).toBe(false);
		expect(() => passwords.addLogins([login('https://a.example/', 'sam', 'one')])).toThrow(phrase('keystoreUnsafe'));
	});

	it('encrypts a store from before encryption was on, and leaves a locked one alone', () => {
		start().addLogins([login('https://a.example/', 'sam', 'one')]);
		fs.mkdirSync(path.dirname(vault), { recursive: true });
		fs.writeFileSync(vault, JSON.stringify({ enabled: true, key: Buffer.from(randomBytes(32).toString('base64')).toString('base64') }));
		const passwords = start();
		expect(passwords.countLogins()).toBe(1);
		const sealed = fs.readFileSync(store());
		expect(sealed.toString('latin1')).not.toContain('a.example');
		expect(start().listLogins()).toHaveLength(1);
		const locked = start();
		locked.keystore.decryptString.mockImplementation(() => {
			throw new Error('keystore refused');
		});
		expect(locked.listLogins()).toEqual([]);
		expect(() => locked.addLogins([login('https://b.example/', 'sam', 'two')])).toThrow(phrase('passwordsNotOverwritten'));
		expect(fs.readFileSync(store())).toEqual(sealed);
		locked.keystore.decryptString.mockImplementation((value) => value.toString('utf8'));
		expect(locked.listLogins()).toHaveLength(1);
	});
});

describe('importing passwords', () => {
	it('adds each account once and keeps the password already saved', () => {
		const passwords = start();
		passwords.addLogins([login('https://a.example/', 'sam', 'kept')]);
		expect(
			passwords.importLogins(
				[
					'name,url,username,password',
					'A,https://A.example/other,sam,changed',
					'A,https://a.example/,jo,second',
					'A,https://a.example/again,jo,third',
					'B,ftp://b.example/,sam,nothing',
				].join('\n')
			)
		).toBe(1);
		expect(passwords.listLogins().map(({ id, username }) => [username, secret(passwords, id)])).toEqual([
			['sam', 'kept'],
			['jo', 'second'],
		]);
	});

	it('makes no store for a file without logins', () => {
		expect(start().importLogins('hello,world\n1,2')).toBe(0);
		expect(fs.existsSync(store())).toBe(false);
	});

	it('exports a file that brings the same logins back', () => {
		const passwords = start();
		const logins = [
			login('https://a.example/x?y=1', 'sam, "the" man', 'a"b,c\nd'),
			login('http://localhost:3000/', '', ' spaces '),
			login('https://b.example/', 'jo', 'pä$$wörd'),
		];
		passwords.addLogins(logins);
		const other = start(path.join(folder, 'other'), 'other');
		expect(other.importLogins(passwords.exportLogins())).toBe(3);
		const opened = other.listLogins().map(({ id, url, username }) => login(url, username, secret(other, id)!));
		expect(opened).toEqual(expect.arrayContaining(logins));
	});

	it('says so when there is nothing to export', () => {
		expect(() => start().exportLogins()).toThrow(phrase('passwordsNone'));
	});
});

describe('the pages a login is for', () => {
	it.each([
		['https://a.example/login', 'https://a.example/', true],
		['https://accounts.a.example/', 'https://www.a.example/', true],
		['https://a.example:8443/', 'https://a.example/', true],
		['https://a.example/', 'http://a.example/', true],
		['http://a.example/', 'https://a.example/', false],
		['https://a.example.evil.example/', 'https://a.example/', false],
		['https://evil-a.example/', 'https://a.example/', false],
		['https://b.github.io/', 'https://a.github.io/', false],
		['https://b.co.uk/', 'https://a.co.uk/', false],
		['https://user:a.example@evil.example/', 'https://a.example/', false],
		['http://localhost:3000/', 'http://localhost:3000/', true],
		['http://localhost:4000/', 'http://localhost:3000/', false],
		['http://192.168.1.1/', 'http://192.168.1.1/', false],
		['https://192.168.1.2/', 'https://192.168.1.1/', false],
		['data:text/html,x', 'https://a.example/', false],
		['about:blank', 'about:blank', false],
		['', 'https://a.example/', false],
	])('on %s a login of %s: %s', (page, saved, fits) => {
		expect(start().canFill(saved, page)).toBe(fits);
	});

	it('lists the login of the exact site first and names the site of a related one', () => {
		const passwords = start();
		passwords.addLogins([
			login('https://other.example/', 'nobody', 'x'),
			login('https://accounts.a.example/', 'related', 'x'),
			login('https://www.a.example/', 'exact', 'x'),
		]);
		expect(passwords.matchLogins('https://www.a.example/login').map(({ username, savedFor }) => [username, savedFor])).toEqual([
			['exact', undefined],
			['related', 'accounts.a.example'],
		]);
		expect(passwords.matchLogins('http://www.a.example/login')).toEqual([]);
	});
});

describe('changing saved logins', () => {
	it('needs the password again when the site changes, and otherwise keeps it', () => {
		const passwords = start();
		passwords.addLogins([login('https://a.example/', 'sam', 'one'), login('https://c.example/', 'jo', 'kept')]);
		const [{ id }, other] = passwords.listLogins();
		expect(() => passwords.updateLogin(id, login('https://b.example/', 'sam', ''))).toThrow(phrase('passwordForSite'));
		expect(() => passwords.updateLogin(id, login('file:///etc/passwd', 'sam', 'x'))).toThrow(phrase('enterHttps'));
		expect(() => passwords.updateLogin('gone', login('https://a.example/', 'sam', 'x'))).toThrow(phrase('passwordGone'));
		passwords.updateLogin(id, login('https://a.example/new', 'samuel', ''));
		expect(passwords.secretFor(id)).toEqual({ url: 'https://a.example/new', username: 'samuel', password: Buffer.from('one') });
		passwords.updateLogin(id, login('https://b.example/', 'samuel', 'two'));
		expect(secret(start(), id)).toBe('two');
		expect(start().listLogins()).toContainEqual(other);
		expect(secret(start(), other.id)).toBe('kept');
	});

	it('adds one typed by hand for a site without a scheme and refuses a second for the same account', () => {
		const passwords = start();
		passwords.addLogin(login('A.example/path?x=1', 'sam', 'one'));
		expect(passwords.listLogins()).toEqual([expect.objectContaining({ url: 'https://a.example/', username: 'sam' })]);
		expect(() => passwords.addLogin(login('https://a.example', 'sam', 'two'))).toThrow(phrase('passwordExists'));
		expect(() => passwords.addLogin(login('https://b.example', 'sam', ''))).toThrow(phrase('enterPassword'));
		expect(() => passwords.addLogin(login('ftp://b.example', 'sam', 'x'))).toThrow(phrase('enterSite'));
		expect(secret(passwords, passwords.listLogins()[0].id)).toBe('one');
	});

	it('brings back the last deleted login once', () => {
		const passwords = start();
		passwords.addLogins([login('https://a.example/', 'sam', 'one'), login('https://b.example/', 'sam', 'two')]);
		const [first, second] = passwords.listLogins();
		passwords.deleteLogin(first.id);
		passwords.deleteLogin(second.id);
		passwords.restoreLogin();
		passwords.restoreLogin();
		expect(passwords.listLogins().map(({ id }) => id)).toEqual([second.id]);
		expect(secret(passwords, second.id)).toBe('two');
	});

	it('leaves a deleted login in no copy of the store, and still brings it back', () => {
		const passwords = start();
		for (const name of ['ann', 'bob', 'cara']) passwords.saveLogin('https://example.com', name, Buffer.from(name));
		expect(fs.readFileSync(`${store()}.bak`, 'utf8')).toContain('bob');
		passwords.deleteLogin(passwords.listLogins().find(({ username }) => username === 'bob')!.id);
		for (const file of fs.readdirSync(folder)) expect(fs.readFileSync(path.join(folder, file), 'utf8')).not.toContain('bob');
		expect(passwords.listLogins().map(({ username }) => username).sort()).toEqual(['ann', 'cara']);
		passwords.restoreLogin();
		expect(passwords.listLogins().map(({ username }) => username).sort()).toEqual(['ann', 'bob', 'cara']);
	});

	it('does not bring a login back in another workspace', () => {
		jest.isolateModules(() => {
			const here = attach(folder, 'default');
			const there = attach(path.join(folder, 'other'), 'other');
			here.addLogins([login('https://a.example/', 'sam', 'one')]);
			there.addLogins([login('https://b.example/', 'sam', 'two')]);
			here.deleteLogin(here.listLogins()[0].id);
			there.restoreLogin();
			expect(there.countLogins()).toBe(1);
			expect(here.countLogins()).toBe(0);
		});
	});

	it('brings nothing back from before all were deleted', () => {
		const passwords = start();
		passwords.addLogins([login('https://a.example/', 'sam', 'one')]);
		passwords.deleteLogin(passwords.listLogins()[0].id);
		passwords.clearLogins();
		passwords.addLogins([login('https://b.example/', 'jo', 'two')]);
		passwords.restoreLogin();
		expect(passwords.listLogins()).toEqual([expect.objectContaining({ username: 'jo' })]);
		expect(passwords.exportLogins()).toContain('two');
	});

	it('leaves nothing behind when all are deleted', () => {
		const passwords = start();
		passwords.addLogins([login('https://a.example/', 'sam', 'one')]);
		passwords.addLogins([login('https://b.example/', 'sam', 'two')]);
		passwords.clearLogins();
		expect(fs.readdirSync(folder)).toEqual([]);
		expect(passwords.listLogins()).toEqual([]);
	});
});

describe('offering to save a sign-in', () => {
	const offer = (passwords: Passwords, url: string, username: string, password: string) =>
		passwords.offerFor(url, username, Buffer.from(password));

	it('offers a new login, a changed password and nothing else', () => {
		const passwords = start();
		expect(offer(passwords, 'https://a.example', 'sam', 'one')).toBe('save');
		passwords.saveLogin('https://a.example/login?token=1', 'sam', Buffer.from('one'));
		expect(offer(passwords, 'https://a.example', 'sam', 'one')).toBeUndefined();
		expect(offer(passwords, 'https://a.example', 'sam', 'two')).toBe('update');
		expect(offer(passwords, 'https://a.example', 'jo', 'two')).toBe('save');
		expect(offer(passwords, 'https://a.example', 'sam', '')).toBeUndefined();
		expect(offer(passwords, 'http://a.example', 'jo', 'two')).toBeUndefined();
	});

	it('saves only the site of the page, and changes the entry it already has', () => {
		const passwords = start();
		passwords.saveLogin('https://a.example/login?token=1', 'sam', Buffer.from('one'));
		passwords.saveLogin('https://b.example/', 'jo', Buffer.from('kept'));
		const [saved, other] = passwords.listLogins();
		expect(saved.url).toBe('https://a.example/');
		passwords.saveLogin('https://a.example/other', 'sam', Buffer.from('two'));
		expect(passwords.listLogins()).toEqual([saved, other]);
		expect([saved.id, other.id].map((id) => secret(passwords, id))).toEqual(['two', 'kept']);
	});

	it('stays quiet on a site the user excluded until it is taken off the list', () => {
		const passwords = start();
		passwords.setNever('https://A.example/login', true);
		passwords.setNever('https://a.example/login', true);
		expect(passwords.neverSites()).toEqual(['a.example']);
		expect(offer(passwords, 'https://a.example', 'sam', 'one')).toBeUndefined();
		expect(offer(passwords, 'https://www.a.example', 'sam', 'one')).toBe('save');
		passwords.setNever('a.example', false);
		expect(offer(passwords, 'https://a.example', 'sam', 'one')).toBe('save');
	});
});

describe('the primary password', () => {
	const filled = (): { passwords: ReturnType<typeof start>; id: string } => {
		const passwords = start();
		passwords.addLogins([login('https://a.example/', 'sam', 'one')]);
		return { passwords, id: passwords.listLogins()[0].id };
	};

	it('closes the passwords until it is entered, also after a restart', () => {
		const { passwords, id } = filled();
		const old = JSON.parse(fs.readFileSync(store(), 'utf8'));
		expect(() => passwords.setPrimary('', 'short', false)).toThrow(phrase('primaryShort'));
		expect(passwords.primaryState()).toEqual({ set: false, locked: false, touch: false });
		passwords.setPrimary('', 'open sesame', false);
		expect(passwords.primaryState()).toEqual({ set: true, locked: false, touch: false });
		const saved = JSON.parse(fs.readFileSync(store(), 'utf8'));
		expect(saved.key).toBeUndefined();
		expect(saved.logins[0].secret).not.toBe(old.logins[0].secret);
		expect(fs.existsSync(`${store()}.bak`)).toBe(false);
		const again = start();
		expect(again.primaryState().locked).toBe(true);
		expect(again.listLogins()).toHaveLength(1);
		expect(() => again.secretFor(id)).toThrow(phrase('passwordsLocked'));
		expect(() => again.addLogins([login('https://b.example/', 'jo', 'two')])).toThrow(phrase('passwordsLocked'));
		expect(() => again.exportLogins()).toThrow(phrase('passwordsLocked'));
		expect(again.offerFor('https://a.example', 'sam', Buffer.from('changed'))).toBeUndefined();
		expect(again.offerFor('https://b.example', 'sam', Buffer.from('new'))).toBe('save');
		expect(() => again.unlockPrimary('open sesame!')).toThrow(phrase('primaryWrong'));
		again.unlockPrimary('open sesame');
		expect(secret(again, id)).toBe('one');
		again.lockPasswords();
		expect(() => again.secretFor(id)).toThrow(phrase('passwordsLocked'));
	});

	it('changes and goes away only with the current one', () => {
		const { passwords, id } = filled();
		passwords.setPrimary('', 'open sesame', false);
		expect(() => passwords.setPrimary('wrong one', 'another one', false)).toThrow(phrase('primaryWrong'));
		expect(() => passwords.setPrimary('wrong one', null, false)).toThrow(phrase('primaryWrong'));
		passwords.setPrimary('open sesame', 'another one', false);
		const again = start();
		expect(() => again.unlockPrimary('open sesame')).toThrow(phrase('primaryWrong'));
		again.setPrimary('another one', null, false);
		const open = start();
		expect(open.primaryState()).toEqual({ set: false, locked: false, touch: false });
		expect(secret(open, id)).toBe('one');
	});

	it('waits half a minute after five wrong tries', () => {
		const { passwords } = filled();
		passwords.setPrimary('', 'open sesame', false);
		passwords.lockPasswords();
		jest.useFakeTimers({ now: 1_000_000_000_000 });
		for (let tries = 0; tries < 5; tries += 1) expect(() => passwords.unlockPrimary('guess')).toThrow(phrase('primaryWrong'));
		expect(() => passwords.unlockPrimary('open sesame')).toThrow(phrase('tooManyWait', { wait: 30 }));
		expect(passwords.primaryState().locked).toBe(true);
		jest.setSystemTime(1_000_000_030_001);
		passwords.unlockPrimary('open sesame');
		expect(passwords.primaryState().locked).toBe(false);
	}, 30_000);

	it('opens with Touch ID only on a Mac where the user allowed it', () => {
		Object.defineProperty(process, 'platform', { value: 'darwin' });
		const { passwords, id } = filled();
		passwords.setPrimary('', 'open sesame', false);
		expect(() => passwords.unlockWithTouch()).toThrow(phrase('touchIdNotSet'));
		passwords.setPrimary('open sesame', 'open sesame', true);
		passwords.lockPasswords();
		passwords.unlockWithTouch();
		expect(secret(passwords, id)).toBe('one');
		Object.defineProperty(process, 'platform', { value: 'win32' });
		passwords.setPrimary('open sesame', 'open sesame', true);
		expect(passwords.primaryState().touch).toBe(false);
	});

	it('leaves passwords without one open when the computer locks', () => {
		const { passwords, id } = filled();
		passwords.lockPasswords();
		expect(secret(passwords, id)).toBe('one');
	});
});

it('tells when a login was last filled', () => {
	const passwords = start();
	passwords.addLogins([login('https://a.example/', 'sam', 'one'), login('https://b.example/', 'jo', 'two')]);
	const [{ id }, other] = passwords.listLogins();
	const before = Date.now();
	passwords.markUsed(id);
	const [used, unused] = start().listLogins();
	expect(used.lastUsed).toBeGreaterThanOrEqual(before);
	expect(unused).toEqual(other);
	expect(secret(passwords, id)).toBe('one');
});
