import { existsSync, readFileSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';
import { CODE } from './hold';
import { restoreHold } from './restore_hold';

/** Puts back the code folders of a restore that stopped before it could swap them back. */
export function recoverRestoredCode(): void {
	const data = userDataLocation();
	const hold = restoreHold();
	const ready = path.join(hold, 'ready');
	if (!existsSync(ready)) return rmSync(hold, { recursive: true, force: true });
	const existing = JSON.parse(readFileSync(ready, 'utf8')) as string[];
	for (const name of Object.keys(CODE)) {
		const live = path.join(data, name);
		const before = path.join(hold, 'before', name);
		if (!existing.includes(name)) rmSync(live, { recursive: true, force: true });
		else if (existsSync(before)) {
			rmSync(live, { recursive: true, force: true });
			renameSync(before, live);
		}
	}
	rmSync(hold, { recursive: true, force: true });
}
