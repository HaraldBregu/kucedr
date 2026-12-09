import { existsSync, readFileSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { userDataLocation } from '../shared/user_data_location';
import { restoreHold } from './restore_hold';
import { isValidJson } from './valid';

export function settleHold(names: string[]): void {
	const data = userDataLocation();
	const hold = restoreHold();
	const ready = path.join(hold, 'ready');
	const use = existsSync(path.join(hold, 'use'));
	if (use || existsSync(ready)) {
		const existing: string[] =
			!use && isValidJson(ready) ? JSON.parse(readFileSync(ready, 'utf8')) : names;
		for (const name of names) {
			const live = path.join(data, name);
			const copy = path.join(hold, use ? 'restored' : 'before', name);
			const aside = path.join(hold, use ? 'before' : 'restored', name);
			if (existing.includes(name) && !existsSync(copy)) continue;
			rmSync(aside, { recursive: true, force: true });
			if (existsSync(live)) renameSync(live, aside);
			if (existsSync(copy)) renameSync(copy, live);
		}
	}
	rmSync(hold, { recursive: true, force: true });
}
