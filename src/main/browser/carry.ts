import { existsSync } from 'node:fs';
import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';
import { mockKey, readChromiumCookies, readChromiumLogins } from './chromium';
import { addSignIns } from './cookies';
import { addLogins } from './passwords';

// The Chrome profile the agent browser used before the pane, at ~/.kucedr/agent-browser.
export function oldAgentProfile(): string | undefined {
	const directory = path.join(userDataLocation(), 'agent-browser');
	return existsSync(path.join(directory, 'Default')) ? directory : undefined;
}

// Brings its saved logins and sign-ins into this workspace's pane. Playwright started that browser
// with a known key on macOS and Linux; on Windows the key sat with the system and cannot be read.
export async function carryOver(): Promise<{ logins: number; signIns: number }> {
	const directory = oldAgentProfile();
	if (!directory) throw new Error('There is no earlier agent browser profile.');
	if (process.platform === 'win32')
		throw new Error('The earlier agent browser kept its sign-ins with Windows, so they cannot be brought over.');
	const profile = path.join(directory, 'Default');
	const key = mockKey();
	return {
		logins: addLogins(readChromiumLogins(profile, key)),
		signIns: await addSignIns(readChromiumCookies(profile, key)),
	};
}
