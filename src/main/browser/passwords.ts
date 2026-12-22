import { safeStorage } from 'electron';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { createCipheriv, createDecipheriv, randomBytes, randomUUID, scryptSync } from 'node:crypto';
import path from 'node:path';
import { getDomain } from 'tldts';
import { isSafeStorageAvailable } from '../shared/safe_storage';
import { VaultError } from '../vault/error';
import { MAGIC } from '../vault/magic';
import { readSealed } from '../vault/read';
import { seal } from '../vault/seal';
import { isVaultEnabled } from '../vault/state';
import { currentWorkspace } from '../workspaces/current';
import { readLogins } from './csv';
import { writeFileAtomic } from './write';
import { BROWSER_FILES } from './stores';

export interface LoginListing {
	readonly id: string;
	readonly url: string;
	readonly username: string;
	// Set when the login was saved for a related host of the same site, e.g. accounts.example.com.
	readonly savedFor?: string;
	// When it was last filled into a page.
	readonly lastUsed?: number;
}

// The store keeps sites and usernames readable, so listing and matching never decrypt a
// password. Each password is encrypted on its own (AES-256-GCM) with a random store key, and
// only that key is sealed by the system keystore.
interface Entry extends Omit<LoginListing, 'savedFor' | 'lastUsed'> {
	readonly created: number;
	readonly used?: number;
	readonly secret: string;
}

interface Store {
	readonly version: 2;
	// The store key sealed by the system keystore; absent while a primary password is set.
	readonly key?: string;
	// With a primary password: the store key encrypted with a key stretched from it, and, when the
	// user allows Touch ID, a copy sealed by the keystore that only a Touch ID check opens.
	readonly primary?: { readonly salt: string; readonly n?: number; readonly wrapped: string; readonly touch?: string };
	readonly logins: Entry[];
	// Hosts where the user chose "Never for this site".
	readonly never?: string[];
}

const cache = new Map<string, { store: Store | undefined; broken: boolean }>();
const storeKeys = new Map<string, Buffer>();

function file(): string {
	return path.join(currentWorkspace().browser, BROWSER_FILES.passwords);
}

function parse(url: string): URL | undefined {
	try {
		return new URL(url);
	} catch {
		return undefined;
	}
}

function host(url: string): string {
	return parse(url)?.host.toLowerCase() ?? '';
}

// A password is only ever offered or filled on a secure page: https, or localhost over http
// for local development. Never on a plain http site.
export function secure(url: string): boolean {
	const parsed = parse(url);
	if (!parsed) return false;
	if (parsed.protocol === 'https:') return true;
	const name = parsed.hostname.toLowerCase();
	return parsed.protocol === 'http:' && (name === 'localhost' || name.endsWith('.localhost') || name === '127.0.0.1' || name === '[::1]');
}

// 'exact' for the same host, 'related' for another host of the same registrable domain under
// the public suffix list (so a.github.io never matches b.github.io), undefined otherwise.
function relation(pageUrl: string, savedUrl: string): 'exact' | 'related' | undefined {
	const page = parse(pageUrl);
	const saved = parse(savedUrl);
	if (!page || !saved || !saved.host) return undefined;
	if (page.host.toLowerCase() === saved.host.toLowerCase()) return 'exact';
	const site = getDomain(page.hostname, { allowPrivateDomains: true });
	return site && site === getDomain(saved.hostname, { allowPrivateDomains: true }) ? 'related' : undefined;
}

// A saved login may be filled on a page only when the page is secure and its site matches the
// login's. Checked again at fill time against the tab's real address, not the page's own report.
export function canFill(savedUrl: string, pageUrl: string): boolean {
	return secure(pageUrl) && relation(pageUrl, savedUrl) !== undefined;
}

// Distinguishes a missing store (safe to create) from one that exists but cannot be read
// (must never be overwritten, or every saved password is lost).
function load(): { store: Store | undefined; broken: boolean } {
	const sealed = file();
	let cached = cache.get(sealed);
	if (cached) return cached;
	if (!existsSync(sealed)) cached = { store: undefined, broken: false };
	else
		try {
			const store = JSON.parse(readSealed(sealed)) as Store;
			cached = { store, broken: store.version !== 2 || !Array.isArray(store.logins) };
		} catch (error) {
			if (error instanceof VaultError) return { store: undefined, broken: true };
			cached = { store: undefined, broken: true };
		}
	cache.set(sealed, cached);
	if (
		cached.store &&
		!cached.broken &&
		isVaultEnabled() &&
		!readFileSync(sealed).subarray(0, MAGIC.length).equals(MAGIC)
	)
		try {
			save(cached.store);
		} catch {
			return cached;
		}
	return cached;
}

export const LOCKED = 'Saved passwords are locked. Enter your primary password to use them.';

function unseal(store: Store): Buffer {
	let storeKey = storeKeys.get(file());
	if (storeKey) return storeKey;
	if (store.primary || !store.key) throw new Error(LOCKED);
	if (!isSafeStorageAvailable()) throw new Error('The system keystore is unavailable, so saved passwords cannot be opened.');
	try {
		storeKey = Buffer.from(safeStorage.decryptString(Buffer.from(store.key, 'base64')), 'base64');
	} catch {
		throw new Error('Your saved passwords could not be opened with the system keystore.');
	}
	storeKeys.set(file(), storeKey);
	return storeKey;
}

// The site and username are bound to the ciphertext, so a password moved to another entry or
// site in the file fails to decrypt instead of being filled there.
function bound(id: string, url: string, username: string): Buffer {
	return Buffer.from(`${id}\n${url}\n${username}`);
}

function encrypt(key: Buffer, id: string, url: string, username: string, password: string | Buffer): string {
	const iv = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(bound(id, url, username));
	const data = Buffer.concat([cipher.update(typeof password === 'string' ? Buffer.from(password) : password), cipher.final()]);
	return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

function decrypt(key: Buffer, entry: Entry): Buffer {
	const raw = Buffer.from(entry.secret, 'base64');
	const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12))
		.setAAD(bound(entry.id, entry.url, entry.username))
		.setAuthTag(raw.subarray(12, 28));
	return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
}

// Keeps the previous copy beside the new one, written atomically.
function save(store: Store): void {
	const target = file();
	if (existsSync(target)) writeFileAtomic(`${target}.bak`, seal(readSealed(target)));
	writeFileAtomic(target, seal(JSON.stringify(store)));
	cache.set(target, { store, broken: false });
}

export function passwordsAvailable(): boolean {
	return isSafeStorageAvailable();
}

// The current store, or a new empty one with a fresh key. Refuses a store that cannot be read.
function writable(): Store {
	if (!isSafeStorageAvailable()) throw new Error('The system keystore is unavailable, so passwords cannot be stored safely.');
	const { store, broken } = load();
	if (broken)
		throw new Error('Your saved passwords could not be read, so nothing was saved — saving would have overwritten them.');
	if (store) return store;
	const storeKey = randomBytes(32);
	storeKeys.set(file(), storeKey);
	return { version: 2, key: safeStorage.encryptString(storeKey.toString('base64')).toString('base64'), logins: [] };
}

export function importLogins(text: string): number {
	return addLogins(readLogins(text));
}

// Logins read from another browser; one already saved for the same username on the same site is kept.
export function addLogins(entries: readonly { url: string; username: string; password: string }[]): number {
	if (!entries.length) return 0;
	const next = writable();
	const key = unseal(next);
	const logins = [...next.logins];
	const seen = new Set(logins.map((login) => `${host(login.url)}\n${login.username}`));
	for (const entry of entries) {
		const dedupe = `${host(entry.url)}\n${entry.username}`;
		if (seen.has(dedupe)) continue;
		seen.add(dedupe);
		const id = randomUUID();
		logins.push({ id, url: entry.url, username: entry.username, created: Date.now(), secret: encrypt(key, id, entry.url, entry.username, entry.password) });
	}
	const added = logins.length - next.logins.length;
	if (added) save({ ...next, logins });
	return added;
}

export function listLogins(): LoginListing[] {
	return (load().store?.logins ?? [])
		.map(({ id, url, username, used }) => ({ id, url, username, ...(used ? { lastUsed: used } : {}) }))
		.sort((a, b) => a.url.localeCompare(b.url));
}

export function countLogins(): number {
	return load().store?.logins.length ?? 0;
}

export function clearLogins(): void {
	rmSync(file(), { force: true });
	rmSync(`${file()}.bak`, { force: true });
	cache.delete(file());
	storeKeys.delete(file());
}

// Every change re-encrypts the password, since each ciphertext is bound to its site and username.
// An empty password keeps the one saved.
export function updateLogin(id: string, change: { url: string; username: string; password: string }): void {
	const { store, broken } = load();
	if (broken || !store) throw new Error('Your saved passwords could not be read.');
	const parsed = parse(change.url);
	if (!parsed || !/^https?:$/.test(parsed.protocol)) throw new Error('Enter a web address that starts with https://.');
	const entry = store.logins.find((login) => login.id === id);
	if (!entry) throw new Error('That saved password is no longer available.');
	if (!change.password && host(parsed.href) !== host(entry.url))
		throw new Error('Enter the password to save it for another site.');
	const key = unseal(store);
	const kept = change.password ? undefined : decrypt(key, entry);
	const password = change.password || kept!.toString('utf8');
	kept?.fill(0);
	const url = parsed.href;
	const next = { ...entry, url, username: change.username, secret: encrypt(key, id, url, change.username, password) };
	save({ ...store, logins: store.logins.map((login) => (login.id === id ? next : login)) });
}

// After a manual sign-in: 'save' for a new login, 'update' when the saved password for this
// username on this host differs, undefined when there is nothing to offer.
export function offerFor(url: string, username: string, password: Buffer): 'save' | 'update' | undefined {
	if (!secure(url) || !password.length) return undefined;
	const { store, broken } = load();
	if (broken || store?.never?.includes(host(url))) return undefined;
	const same = store?.logins.find((login) => host(login.url) === host(url) && login.username === username);
	if (!store || !same) return 'save';
	// Locked behind the primary password: the saved one cannot be compared, so nothing is offered.
	if (store.primary && !storeKeys.has(file())) return undefined;
	const saved = decrypt(unseal(store), same);
	const changed = !saved.equals(password);
	saved.fill(0);
	return changed ? 'update' : undefined;
}

// Saves a login typed by hand, replacing the password of the same username on the same host.
export function saveLogin(url: string, username: string, password: Buffer): void {
	const store = writable();
	const key = unseal(store);
	const same = store.logins.find((login) => host(login.url) === host(url) && login.username === username);
	const id = same?.id ?? randomUUID();
	const savedUrl = same?.url ?? `${new URL(url).origin}/`;
	const entry: Entry = {
		id,
		url: savedUrl,
		username,
		created: same?.created ?? Date.now(),
		secret: encrypt(key, id, savedUrl, username, password),
	};
	save({ ...store, logins: same ? store.logins.map((login) => (login.id === id ? entry : login)) : [...store.logins, entry] });
}

export function neverSites(): string[] {
	return [...(load().store?.never ?? [])].sort();
}

export function setNever(url: string, never: boolean): void {
	const store = writable();
	const site = url.includes('://') ? host(url) : url.toLowerCase();
	const rest = (store.never ?? []).filter((item) => item !== site);
	save({ ...store, never: never ? [...rest, site] : rest });
}

// The last deleted login, kept in memory so the delete can be undone; its password stays encrypted.
let deleted: { file: string; entry: Entry } | undefined;

export function deleteLogin(id: string): void {
	const { store, broken } = load();
	if (broken || !store) throw new Error('Your saved passwords could not be read.');
	const entry = store.logins.find((login) => login.id === id);
	if (!entry) throw new Error('That saved password is no longer available.');
	deleted = { file: file(), entry };
	save({ ...store, logins: store.logins.filter((login) => login.id !== id) });
}

export function restoreLogin(): void {
	const { store } = load();
	const last = deleted;
	deleted = undefined;
	if (!store || !last || last.file !== file() || store.logins.some((login) => login.id === last.entry.id)) return;
	save({ ...store, logins: [...store.logins, last.entry] });
}

// A login typed into Settings by hand. A saved login for the same username on the same site is
// refused rather than replaced.
export function addLogin(change: { url: string; username: string; password: string }): void {
	const parsed = parse(/^[a-z][a-z0-9+.-]*:\/\//i.test(change.url) ? change.url : `https://${change.url}`);
	if (!parsed || !/^https?:$/.test(parsed.protocol) || !parsed.host) throw new Error('Enter the site’s web address.');
	if (!change.password) throw new Error('Enter the password.');
	const existing = load().store?.logins.some(
		(login) => host(login.url) === parsed.host.toLowerCase() && login.username === change.username
	);
	if (existing) throw new Error('A password for this username on this site is already saved.');
	saveLogin(parsed.href, change.username, Buffer.from(change.password));
}

export function markUsed(id: string): void {
	const { store, broken } = load();
	if (broken || !store) return;
	save({ ...store, logins: store.logins.map((login) => (login.id === id ? { ...login, used: Date.now() } : login)) });
}

// Every saved login in the CSV layout other browsers import (name, url, username, password).
export function exportLogins(): string {
	const { store, broken } = load();
	if (broken) throw new Error('Your saved passwords could not be read.');
	if (!store?.logins.length) throw new Error('There are no saved passwords to export.');
	const key = unseal(store);
	const cell = (value: string): string => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
	const rows = store.logins.map((entry) => {
		const password = decrypt(key, entry);
		const row = [host(entry.url), entry.url, entry.username, password.toString('utf8')].map(cell).join(',');
		password.fill(0);
		return row;
	});
	return ['name,url,username,password', ...rows].join('\n') + '\n';
}

const STRETCH_N = 2 ** 17;

// scrypt: a fraction of a second here, costly for anyone guessing offline. A store with no n was
// made with N = 2^15.
function stretch(password: string, salt: Buffer, n = 2 ** 15): Buffer {
	return scryptSync(password.normalize('NFKC'), salt, 32, { N: n, r: 8, p: 1, maxmem: 256 * 1024 * 1024 });
}

function wrap(kek: Buffer, storeKey: Buffer): string {
	const iv = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', kek, iv);
	const data = Buffer.concat([cipher.update(storeKey), cipher.final()]);
	return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

function unwrap(kek: Buffer, wrapped: string): Buffer {
	const raw = Buffer.from(wrapped, 'base64');
	const decipher = createDecipheriv('aes-256-gcm', kek, raw.subarray(0, 12)).setAuthTag(raw.subarray(12, 28));
	return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
}

let failures = 0;
let blockedUntil = 0;

export function primaryState(): { set: boolean; locked: boolean; touch: boolean } {
	const { store } = load();
	return {
		set: Boolean(store?.primary),
		locked: Boolean(store?.primary) && !storeKeys.has(file()),
		touch: Boolean(store?.primary?.touch),
	};
}

// Opens the store with the primary password. Repeated failures wait 30 seconds.
export function unlockPrimary(password: string): void {
	const { store, broken } = load();
	if (broken || !store?.primary) return;
	const wait = Math.ceil((blockedUntil - Date.now()) / 1000);
	if (wait > 0) throw new Error(`Too many attempts. Try again in ${wait} seconds.`);
	try {
		const { salt, n, wrapped } = store.primary;
		storeKeys.set(file(), unwrap(stretch(password, Buffer.from(salt, 'base64'), n), wrapped));
		failures = 0;
	} catch {
		failures += 1;
		if (failures >= 5) {
			failures = 0;
			blockedUntil = Date.now() + 30_000;
		}
		throw new Error('Wrong primary password.');
	}
}

// After a Touch ID check by the caller: opens the store with the keystore-sealed copy.
export function unlockWithTouch(): void {
	const { store } = load();
	if (!store?.primary?.touch) throw new Error('Touch ID is not set up for saved passwords.');
	storeKeys.set(file(), Buffer.from(safeStorage.decryptString(Buffer.from(store.primary.touch, 'base64')), 'base64'));
}

export function lockPasswords(): void {
	for (const [sealed, storeKey] of storeKeys) {
		if (!cache.get(sealed)?.store?.primary) continue;
		storeKey.fill(0);
		storeKeys.delete(sealed);
	}
}

// Sets, changes or removes the primary password. current is needed while one is set.
export function setPrimary(current: string, next: string | null, touch: boolean): void {
	const store = writable();
	if (store.primary) unlockPrimary(current);
	const storeKey = unseal(store);
	if (next === null) {
		const { primary: _, ...rest } = store;
		save({ ...rest, key: safeStorage.encryptString(storeKey.toString('base64')).toString('base64') });
		return;
	}
	if (next.length < 8) throw new Error('The primary password needs at least 8 characters.');
	const salt = randomBytes(16);
	const fresh = randomBytes(32);
	const { key: _, ...rest } = store;
	save({
		...rest,
		logins: store.logins.map((entry) => {
			const password = decrypt(storeKey, entry);
			const secret = encrypt(fresh, entry.id, entry.url, entry.username, password);
			password.fill(0);
			return { ...entry, secret };
		}),
		primary: {
			salt: salt.toString('base64'),
			n: STRETCH_N,
			wrapped: wrap(stretch(next, salt, STRETCH_N), fresh),
			...(touch && process.platform === 'darwin'
				? { touch: safeStorage.encryptString(fresh.toString('base64')).toString('base64') }
				: {}),
		},
	});
	storeKeys.set(file(), fresh);
	storeKey.fill(0);
	deleted = undefined;
	rmSync(`${file()}.bak`, { force: true });
}

// Which system keystore seals the store key.
export function keystoreName(): string {
	if (process.platform === 'darwin') return 'macOS Keychain';
	if (process.platform === 'win32') return 'Windows Data Protection';
	return safeStorage.getSelectedStorageBackend();
}

export function matchLogins(url: string): LoginListing[] {
	if (!secure(url)) return [];
	return (load().store?.logins ?? [])
		.flatMap(({ id, url: at, username }): LoginListing[] => {
			const match = relation(url, at);
			if (!match) return [];
			return [{ id, url: at, username, ...(match === 'related' ? { savedFor: host(at) } : {}) }];
		})
		.sort((a, b) => Number(Boolean(a.savedFor)) - Number(Boolean(b.savedFor)));
}

// Returned only to the fill code in main, never over IPC, never to the model. The password is a
// buffer the caller wipes once it has been inserted.
export function secretFor(id: string): { url: string; username: string; password: Buffer } | undefined {
	const { store } = load();
	const entry = store?.logins.find((login) => login.id === id);
	if (!store || !entry) return undefined;
	return { url: entry.url, username: entry.username, password: decrypt(unseal(store), entry) };
}
