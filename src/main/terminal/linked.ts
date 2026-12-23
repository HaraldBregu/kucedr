import { mkdirSync, readdirSync, readlinkSync, rmSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { codexHome } from '../shared/codex_home';
import { userDataLocation } from '../shared/user_data_location';

// The CODEX_HOME of a terminal a bot opened: the user's own through links, with its sign-in, settings and sessions, but without
// the rules and hooks, which can run a command or answer for the user unasked and which Codex has no option to leave out here.
// It stays in place, since Codex notes the paths of its sessions.
// ponytail: Windows links files only for administrators or in developer mode, so there such a terminal may not start; a sign-in
// Codex keeps in the system's keychain is not found here, and Codex asks for one.
export function codexFolder(home?: string): string {
	const users = codexHome(home);
	const folder = path.join(userDataLocation(), 'terminal', 'codex');
	mkdirSync(path.join(users, 'sessions'), { recursive: true });
	mkdirSync(folder, { recursive: true });
	for (const name of ['rules', 'hooks.json']) rmSync(path.join(folder, name), { recursive: true, force: true });
	for (const name of readdirSync(users)) {
		if (name === 'rules' || name === 'hooks.json') continue;
		const link = path.join(folder, name);
		try {
			if (readlinkSync(link) === path.join(users, name)) continue;
		} catch {
			// Not a link yet.
		}
		rmSync(link, { recursive: true, force: true });
		symlinkSync(path.join(users, name), link, 'junction');
	}
	return folder;
}
