import { VaultError } from '../vault/error';
import { readSealed } from '../vault/read';
import { seal } from '../vault/seal';
import path from 'node:path';
import { currentWorkspace } from '../workspaces/current';
import { aside } from './aside';
import { later } from './later';
import { library } from './library';
import { writeFileAtomic } from './write';
import { BROWSER_FILES } from './stores';

export const HISTORY_LIMIT = 5_000;
const DELAY_MS = 2_000;
const TITLE_DELAY_MS = 60_000;

export interface Visit {
	url: string;
	title: string;
	visits: number;
	last: number;
}

const cached = new Map<string, Visit[]>();
const timers = new Map<string, NodeJS.Timeout>();
const slow = new Set<string>();

// What waits to be saved would bring back the folder of a workspace that was deleted.
export function dropHistory(directory: string): void {
	const file = path.join(directory, BROWSER_FILES.history);
	clearTimeout(timers.get(file));
	timers.delete(file);
	slow.delete(file);
	cached.delete(file);
}

export function history(next?: Visit[], now = false): Visit[] {
	const file = path.join(currentWorkspace().browser, BROWSER_FILES.history);
	const write = (): void => {
		clearTimeout(timers.get(file));
		timers.delete(file);
		slow.delete(file);
		writeFileAtomic(file, seal(JSON.stringify(cached.get(file))));
	};
	if (next) {
		const retitled = next === cached.get(file);
		if (!retitled)
			cached.set(
				file,
				[...next].sort((a, b) => b.last - a.last).slice(0, HISTORY_LIMIT)
			);
		if (!timers.has(file) || (slow.has(file) && !retitled)) {
			clearTimeout(timers.get(file));
			timers.set(file, later(write, retitled ? TITLE_DELAY_MS : DELAY_MS));
			if (retitled) slow.add(file);
			else slow.delete(file);
		}
	}
	if (now && timers.has(file)) write();
	let list = cached.get(file);
	if (!list) {
		library();
		try {
			list = JSON.parse(readSealed(file)) as Visit[];
		} catch (error) {
			if (error instanceof VaultError) throw error;
			aside(file);
			list = [];
		}
		cached.set(file, list);
	}
	return list;
}
