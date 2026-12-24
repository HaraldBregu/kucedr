import { createDecipheriv, createHash, pbkdf2Sync } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { CookiesSetDetails } from 'electron';
import { withCopy } from './query';
import { phrase } from '../phrase';

// Chromium on macOS and Linux encrypts saved passwords and cookie values with AES-128-CBC under a
// key derived from a password the system keeps: the Keychain on macOS, the keyring on Linux. Started
// by Playwright it uses a mock keychain ("mock_password") on macOS and a basic store ("peanuts") on
// Linux; checked against the old agent profile, whose 69 cookies all opened with it.
function derive(password: string): Buffer {
	return pbkdf2Sync(password, 'saltysalt', process.platform === 'darwin' ? 1003 : 1, 16, 'sha1');
}

export function mockKey(): Buffer {
	return derive(process.platform === 'darwin' ? 'mock_password' : 'peanuts');
}

// The browser's own password from the macOS Keychain; macOS asks the user whether Kucedr may read
// it, which is the consent this import relies on.
export function keychainKey(service: string): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		execFile('/usr/bin/security', ['find-generic-password', '-w', '-s', service], { timeout: 120_000 }, (error, stdout) => {
			if (error) reject(new Error(phrase('keychainRefused', { service })));
			else resolve(derive(String(stdout).trim()));
		});
	});
}

function decrypt(value: Uint8Array, key: Buffer): Buffer | undefined {
	const raw = Buffer.from(value);
	if (raw.length < 4 || !/^v1[01]$/.test(raw.subarray(0, 3).toString('latin1'))) return undefined;
	try {
		const decipher = createDecipheriv('aes-128-cbc', key, Buffer.alloc(16, ' '));
		return Buffer.concat([decipher.update(raw.subarray(3)), decipher.final()]);
	} catch {
		return undefined;
	}
}

export interface ReadLogin {
	readonly url: string;
	readonly username: string;
	readonly password: string;
}

export function readChromiumLogins(profile: string, key: Buffer): ReadLogin[] {
	const file = path.join(profile, 'Login Data');
	if (!existsSync(file)) return [];
	return withCopy(file, (database) =>
		(
			database.prepare('SELECT origin_url, username_value, password_value FROM logins WHERE blacklisted_by_user = 0').all() as {
				origin_url: string;
				username_value: string;
				password_value: Uint8Array;
			}[]
		).flatMap((row) => {
			const password = decrypt(row.password_value, key);
			return password && /^https?:/i.test(row.origin_url)
				? [{ url: row.origin_url, username: row.username_value, password: password.toString('utf8') }]
				: [];
		})
	);
}

const SAME_SITE = ['no_restriction', 'lax', 'strict'] as const;

function cookieDetails(
	host: string,
	name: string,
	value: string,
	cookiePath: string,
	secure: boolean,
	httpOnly: boolean,
	sameSite: CookiesSetDetails['sameSite'],
	expires: number | undefined
): CookiesSetDetails {
	return {
		url: `${secure ? 'https' : 'http'}://${host.replace(/^\./, '')}${cookiePath || '/'}`,
		name,
		value,
		path: cookiePath || '/',
		secure,
		httpOnly,
		// Chromium refuses SameSite=None on a cookie that is not secure, and treats it as unspecified.
		sameSite: sameSite === 'no_restriction' && !secure ? 'unspecified' : sameSite,
		...(host.startsWith('.') ? { domain: host } : {}),
		...(expires ? { expirationDate: expires } : {}),
	};
}

// Cookies still valid, from a Chromium profile. Newer databases put a hash of the host in front of
// each value, which is dropped.
export function readChromiumCookies(profile: string, key: Buffer): CookiesSetDetails[] {
	const file = [path.join(profile, 'Network', 'Cookies'), path.join(profile, 'Cookies')].find((candidate) =>
		existsSync(candidate)
	);
	if (!file) return [];
	const now = Date.now() / 1000;
	return withCopy(file, (database) => {
		const version = Number(
			(database.prepare("SELECT value FROM meta WHERE key = 'version'").get() as { value?: string } | undefined)?.value ?? 0
		);
		const partitioned = (database.prepare('PRAGMA table_info(cookies)').all() as { name: string }[]).some(
			(column) => column.name === 'top_frame_site_key'
		);
		// Expiry times are microseconds since 1601, too large for a plain number.
		const query = database.prepare(
			`SELECT host_key, name, value, encrypted_value, path, expires_utc, is_secure, is_httponly, samesite FROM cookies${
				partitioned ? " WHERE top_frame_site_key = ''" : ''
			}`
		);
		query.setReadBigInts(true);
		return (
			query.all() as {
				host_key: string;
				name: string;
				value: string;
				encrypted_value: Uint8Array;
				path: string;
				expires_utc: number | bigint;
				is_secure: bigint;
				is_httponly: bigint;
				samesite: bigint;
			}[]
		).flatMap((row) => {
			// Microseconds since 1601; 0 for a cookie that ends with the session.
			const expires = Number(row.expires_utc) ? Number(row.expires_utc) / 1e6 - 11_644_473_600 : undefined;
			if (expires !== undefined && expires < now) return [];
			// From version 24 the value starts with the SHA-256 of its host, which also proves the key.
			const opened = row.value ? undefined : decrypt(row.encrypted_value, key);
			if (
				opened &&
				version >= 24 &&
				!opened.subarray(0, 32).equals(createHash('sha256').update(row.host_key).digest())
			)
				return [];
			const plain = row.value || opened?.subarray(version >= 24 ? 32 : 0).toString('utf8');
			if (plain === undefined) return [];
			return [
				cookieDetails(
					row.host_key,
					row.name,
					plain,
					row.path,
					Number(row.is_secure) === 1,
					Number(row.is_httponly) === 1,
					Number(row.samesite) >= 0 && Number(row.samesite) <= 2 ? SAME_SITE[Number(row.samesite)] : 'unspecified',
					expires
				),
			];
		});
	});
}

// Firefox keeps cookie values in plain text.
export function readFirefoxCookies(profile: string): CookiesSetDetails[] {
	const file = path.join(profile, 'cookies.sqlite');
	if (!existsSync(file)) return [];
	const now = Date.now() / 1000;
	return withCopy(file, (database) =>
		(
			database
				.prepare("SELECT host, name, value, path, expiry, isSecure, isHttpOnly, sameSite FROM moz_cookies WHERE originAttributes = ''")
				.all() as {
				host: string;
				name: string;
				value: string;
				path: string;
				expiry: number | bigint;
				isSecure: number;
				isHttpOnly: number;
				sameSite: number;
			}[]
		).flatMap((row) => {
			// Newer Firefox stores the expiry in milliseconds.
			const raw = Number(row.expiry);
			const expires = raw > 1e11 ? raw / 1000 : raw;
			if (expires && expires < now) return [];
			return [
				cookieDetails(
					row.host,
					row.name,
					row.value,
					row.path,
					row.isSecure === 1,
					row.isHttpOnly === 1,
					row.sameSite === 1 ? 'lax' : row.sameSite === 2 ? 'strict' : 'no_restriction',
					expires || undefined
				),
			];
		})
	);
}
