import { copyFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { VaultError } from '../vault/error';
import { readSealed } from '../vault/read';
import { seal } from '../vault/seal';
import { currentWorkspace } from '../workspaces/current';
import { aside } from './aside';
import type { Visit } from './history';
import { writeFileAtomic } from './write';
import { BROWSER_FILES } from './stores';

export const DEFAULT_SEARCH = 'https://duckduckgo.com/?q=%s';

export interface Library {
	// folder is a path such as "Work/Projects"; none means the top level.
	bookmarks: { url: string; title: string; folder?: string }[];
	// Folders with nothing in them yet; the others are known from their bookmarks.
	folders?: string[];
	search: string;
}

const cache = new Map<string, Library>();

export function library(next?: Library): Library {
	const directory = currentWorkspace().browser;
	const file = path.join(directory, BROWSER_FILES.library);
	if (next) {
		if (existsSync(file)) copyFileSync(file, `${file}.bak`);
		writeFileAtomic(file, seal(JSON.stringify({ bookmarks: next.bookmarks, folders: next.folders, search: next.search })));
		cache.set(file, next);
	}
	let cached = cache.get(file);
	if (!cached) {
		const empty: Library = { bookmarks: [], search: DEFAULT_SEARCH };
		const parse = (name: string): Library => {
			const { history, ...saved } = JSON.parse(readSealed(name)) as Library & { history?: Visit[] };
			const moved = path.join(directory, BROWSER_FILES.history);
			if (history && !existsSync(moved)) writeFileAtomic(moved, seal(JSON.stringify(history)));
			return { ...empty, ...saved };
		};
		try {
			cached = parse(file);
		} catch (error) {
			if (error instanceof VaultError) throw error;
			aside(file);
			try {
				cached = parse(`${file}.bak`);
			} catch (error) {
				if (error instanceof VaultError) throw error;
				cached = empty;
			}
		}
		cache.set(file, cached);
	}
	return cached;
}
