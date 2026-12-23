import { readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';
import { hooks } from '../tasks/tasks_hook_state';

// Removes the files of launches whose program is gone (see launch.ts): one that ended while nobody heard of it, as when the
// computer was shut down, left them.
export function removeLeftover(): void {
	const folder = path.join(userDataLocation(), 'terminal');
	try {
		for (const name of readdirSync(folder)) {
			const id = /^(terminal-.+)\.(?:header|json|md)$/.exec(name)?.[1];
			if (id && !hooks.has(id)) rmSync(path.join(folder, name), { force: true });
		}
	} catch {
		// Nothing was launched yet, or the next start removes them.
	}
}
