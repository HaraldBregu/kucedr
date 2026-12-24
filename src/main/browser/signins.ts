import { existsSync } from 'node:fs';
import path from 'node:path';
import { keychainKey, mockKey, readChromiumCookies, readFirefoxCookies } from './chromium';
import { addSignIns } from './cookies';

// Where a profile keeps its sign-ins, if Kucedr may read them on this system: Firefox's plain
// cookie file anywhere; a Chromium cookie database on macOS (the system asks the user first) and
// Linux. Chrome on Windows binds its cookies to itself, and that is not worked around.
export function signInStore(directory: string): 'firefox' | 'chromium' | undefined {
	if (existsSync(path.join(directory, 'cookies.sqlite'))) return 'firefox';
	if (process.platform === 'win32') return undefined;
	const chromium = [path.join(directory, 'Network', 'Cookies'), path.join(directory, 'Cookies')];
	return chromium.some((file) => existsSync(file)) ? 'chromium' : undefined;
}

// The browser's Keychain item, named after it: "Chrome Safe Storage", "Brave Safe Storage" and so
// on. A name with no item fails without a prompt, so the first that exists is the one asked for.
async function chromiumKey(app: string, keys: Map<string, Promise<Buffer>>): Promise<Buffer> {
	if (process.platform !== 'darwin') return mockKey();
	const names = [...new Set([`${app} Safe Storage`, `${app.split(' ')[0]} Safe Storage`])];
	let failure: unknown;
	for (const name of names) {
		try {
			const key = keys.get(name) ?? keychainKey(name);
			keys.set(name, key);
			return await key;
		} catch (error) {
			failure = error;
		}
	}
	throw failure;
}

export async function importSignIns(directory: string, app: string, keys: Map<string, Promise<Buffer>>): Promise<number> {
	const store = signInStore(directory);
	if (store === 'firefox') return addSignIns(readFirefoxCookies(directory));
	if (store === 'chromium') return addSignIns(readChromiumCookies(directory, await chromiumKey(app, keys)));
	return 0;
}
