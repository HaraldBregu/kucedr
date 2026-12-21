import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { atomicWriteFile } from '../agent/session/session_atomic_write';
import { agentLocation } from '../shared/agent_location';
import { userDataLocation } from '../shared/user_data_location';
import { VaultError } from '../vault/error';
import { formatIdentity } from './legacy/identity';
import { readLegacy } from './legacy/read';
import { formatSoul } from './legacy/soul';
import { formatUser } from './legacy/user';
import { profilePath } from './path';

export function migrateProfiles(): void {
	const system = path.dirname(profilePath('USER.md'));
	const marker = path.join(system, '.legacy-profiles-migrated');
	if (existsSync(marker)) return;
	mkdirSync(system, { recursive: true });
	const data = userDataLocation();
	for (const [name, folder, format] of [
		['IDENTITY.md', 'identity', formatIdentity],
		['SOUL.md', 'soul', formatSoul],
		['USER.md', 'user', formatUser],
	] as const) {
		const file = profilePath(name);
		if (existsSync(file)) continue;
		try {
			const settings = readLegacy(path.join(data, folder, 'settings.json'));
			const content = (
				settings === undefined
					? readLegacy(path.join(data, folder, name)) ?? readLegacy(path.join(agentLocation(), name))
					: format(JSON.parse(settings))
			)?.trim();
			if (content) atomicWriteFile(file, `${content}\n`);
		} catch (error) {
			if (error instanceof VaultError) return;
		}
	}
	writeFileSync(marker, '', { mode: 0o600 });
}
